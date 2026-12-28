import { convertQuantity } from './units'
import { countUnit, planPurchase, round, type Amount } from './purchase'

// Turning planned dishes into shopping-list items, without touching the
// database: `POST /api/shopping-list/generate` loads the inputs and stores the
// result.
//
//  1. every ingredient line of the planned recipes (once per planned
//     occurrence, so a dish planned twice is bought for twice) and every
//     planned product becomes a line
//  2. lines are merged per ingredient, summing quantities after converting
//     compatible units (200 g + 0.5 kg → 700 g): the *need*. Lines whose units
//     can't be converted (pieces vs g) stay separate items; unmeasured lines
//     ("salt to taste") fold into a measured item of the same ingredient
//  3. the need is compared with pantry stock (see `planPurchase`): stock that
//     covers it makes a `covered` item ("already at home"); otherwise the
//     shortfall is rounded up to whole packs
//
// Items already on the list (append mode) are merged into instead of added:
// their need grows by the new one and is planned again against current stock,
// so an item can move from "already at home" to "to buy", never back.

/** One ingredient line of a planned recipe (a `recipe_ingredients` row). */
export interface RecipeLine {
  recipe_id: string
  ingredient_id: string
  quantity: number | null
  unit: string | null
}

/** A single product planned in the meal plan (e.g. 30 g of nuts as a snack). */
export interface ProductLine {
  ingredient_id: string
  quantity: number | null
  unit: string | null
  /** The meal-plan week (its Monday) the product is planned in. */
  week: string
}

/** What the pantry has of an ingredient and how the product is sold. */
export interface PantryState {
  stock: Amount | null
  /** null = sold loose, in any amount. */
  pack: Amount | null
}

/** The `shopping_list_items` columns that planning sets. */
export interface ListItemState {
  /** The amount to buy; null when covered or unmeasured. */
  quantity: number | null
  unit: string | null
  /** Stock covers the need: listed as "already at home". */
  covered: boolean
  /** What the planned dishes use; null for unmeasured lines. */
  need_quantity: number | null
  need_unit: string | null
  /** The recipes the item is for. */
  recipe_ids: string[]
  /** Mondays of the weeks whose planned products the item is for. */
  snack_weeks: string[]
}

/** An unchecked, recipe-generated item already on the list. */
export interface ListedItem extends ListItemState {
  id: string
  ingredient_id: string
}

export interface ShoppingListInput {
  /** The planned recipes, one id per planned occurrence. */
  recipeIds: string[]
  /** The ingredient lines of those recipes (each recipe's lines once). */
  recipeLines: RecipeLine[]
  products: ProductLine[]
  /** Pantry state by ingredient id; a missing ingredient has no stock and is sold loose. */
  pantry: ReadonlyMap<string, PantryState>
  /** Items to merge into (append mode); empty to plan a fresh list. */
  listed: ListedItem[]
}

export interface ShoppingListPlan {
  /** Items to add to the list. */
  added: Array<ListItemState & { ingredient_id: string }>
  /** New state of items already on the list, by item id. */
  updated: Map<string, ListItemState>
}

interface Line {
  quantity: number | null
  unit: string | null
  recipeId: string | null
  week: string | null
}

/** Lines of one ingredient whose units are mutually convertible. */
interface Group {
  ingredientId: string
  lines: Line[]
  recipeIds: Set<string>
  snackWeeks: Set<string>
}

const NO_PANTRY: PantryState = { stock: null, pack: null }

export function planShoppingList(input: ShoppingListInput): ShoppingListPlan {
  const added: ShoppingListPlan['added'] = []
  const updated = new Map<string, ListItemState>()
  const current = (item: ListedItem): ListItemState => updated.get(item.id) ?? stateOf(item)

  const listedByIngredient = new Map<string, ListedItem[]>()
  for (const item of input.listed) {
    const list = listedByIngredient.get(item.ingredient_id) ?? []
    list.push(item)
    listedByIngredient.set(item.ingredient_id, list)
  }

  for (const group of groupLines(collectLines(input))) {
    const { stock, pack } = input.pantry.get(group.ingredientId) ?? NO_PANTRY
    const recipe_ids = [...group.recipeIds]
    const snack_weeks = [...group.snackWeeks].sort()
    const listed = listedByIngredient.get(group.ingredientId) ?? []
    const merged = (item: ListedItem) => ({
      recipe_ids: [...new Set([...current(item).recipe_ids, ...recipe_ids])],
      snack_weeks: [...new Set([...current(item).snack_weeks, ...snack_weeks])].sort(),
    })

    // Unmeasured only ("salt to taste"): any stock covers it, otherwise buy
    // one pack (or an unmeasured "just buy it" item).
    if (group.lines.every((l) => l.quantity === null)) {
      const onList = listed[0]
      if (onList) {
        updated.set(onList.id, { ...current(onList), ...merged(onList) })
        continue
      }
      added.push({
        ingredient_id: group.ingredientId,
        covered: stock !== null,
        quantity: stock ? null : (pack?.quantity ?? null),
        unit: stock ? null : (pack?.unit ?? group.lines[0]!.unit),
        need_quantity: null,
        need_unit: null,
        recipe_ids,
        snack_weeks,
      })
      continue
    }

    const need = totalNeed(group.lines)

    // Same product already on the list with a convertible (or no) amount: its
    // need grows by this one, and the total is planned again.
    const match = listed.find((item) => {
      const s = current(item)
      if (s.need_quantity !== null) return compatible(s.need_unit, need.unit)
      return s.quantity === null || compatible(s.unit, need.unit)
    })
    if (match) {
      const s = current(match)
      const total = {
        quantity: round(priorNeed(s, need.unit, stock) + need.quantity),
        unit: need.unit,
      }
      updated.set(match.id, {
        ...replan(s, total, stock, pack),
        need_quantity: total.quantity,
        need_unit: total.unit,
        ...merged(match),
      })
      continue
    }

    const plan = planPurchase(need, stock, pack)
    added.push({
      ingredient_id: group.ingredientId,
      covered: plan.covered,
      quantity: plan.covered ? null : plan.quantity,
      unit: plan.covered ? null : plan.unit,
      need_quantity: need.quantity,
      need_unit: need.unit,
      recipe_ids,
      snack_weeks,
    })
  }

  return { added, updated }
}

/** Every planned line, recipe quantities multiplied by how often the recipe is planned. */
function collectLines(input: ShoppingListInput): Array<Line & { ingredientId: string }> {
  const occurrences = new Map<string, number>()
  for (const id of input.recipeIds) occurrences.set(id, (occurrences.get(id) ?? 0) + 1)

  const raw = [
    ...input.recipeLines.map((l) => ({
      ...l,
      times: occurrences.get(l.recipe_id) ?? 1,
      week: null,
    })),
    ...input.products.map((l) => ({ ...l, times: 1, recipe_id: null })),
  ]
  return raw.map((l) => {
    const quantity = typeof l.quantity === 'number' ? l.quantity * l.times : null
    return {
      ingredientId: l.ingredient_id,
      quantity,
      // Unmeasured lines keep their raw unit so they don't display as "pieces".
      unit: quantity === null ? l.unit?.trim() || null : countUnit(l.unit),
      recipeId: l.recipe_id,
      week: l.week,
    }
  })
}

/**
 * Lines per ingredient, split where units can't be converted into each other.
 * Unmeasured lines fold into the ingredient's first measured group; only an
 * ingredient with nothing measured gets an unmeasured group of its own.
 */
function groupLines(lines: Array<Line & { ingredientId: string }>): Group[] {
  const groupsByIngredient = new Map<string, Group[]>()
  const unmeasured = new Map<string, Line[]>()

  for (const { ingredientId, ...line } of lines) {
    if (line.quantity === null) {
      const list = unmeasured.get(ingredientId) ?? []
      list.push(line)
      unmeasured.set(ingredientId, list)
      continue
    }
    const groups = groupsByIngredient.get(ingredientId) ?? []
    const group = groups.find((g) => compatible(line.unit, g.lines[0]!.unit))
    if (group) {
      group.lines.push(line)
      addSources(group, [line])
    } else {
      groups.push(newGroup(ingredientId, [line], [line]))
    }
    groupsByIngredient.set(ingredientId, groups)
  }

  for (const [ingredientId, list] of unmeasured) {
    const measured = groupsByIngredient.get(ingredientId)
    if (measured) addSources(measured[0]!, list)
    else groupsByIngredient.set(ingredientId, [newGroup(ingredientId, [list[0]!], list)])
  }

  return [...groupsByIngredient.values()].flat()
}

/** A group of `lines`, for the recipes and weeks of `sources`. */
function newGroup(ingredientId: string, lines: Line[], sources: Line[]): Group {
  const group: Group = { ingredientId, lines, recipeIds: new Set(), snackWeeks: new Set() }
  addSources(group, sources)
  return group
}

function addSources(group: Group, lines: Line[]): void {
  for (const l of lines) {
    if (l.recipeId) group.recipeIds.add(l.recipeId)
    if (l.week) group.snackWeeks.add(l.week)
  }
}

/**
 * The summed need of mutually convertible lines, in the finest unit used (g
 * over kg, tsp over tbsp) so merged amounts stay whole numbers where possible.
 */
function totalNeed(lines: Line[]): Amount {
  const unit = lines
    .map((l) => l.unit!)
    .reduce((best, u) => ((convertQuantity(1, u, best) ?? 1) < 1 ? u : best))
  let quantity = 0
  for (const l of lines) quantity += convertQuantity(l.quantity, l.unit, unit) ?? 0
  return { quantity: round(quantity), unit }
}

/**
 * The amount to buy for a listed item whose need grew to `need`. Never undoes
 * "buy anyway" or a raised amount: an item already to buy keeps at least what
 * it had.
 */
function replan(
  item: ListItemState,
  need: Amount,
  stock: Amount | null,
  pack: Amount | null,
): Pick<ListItemState, 'covered' | 'quantity' | 'unit'> {
  const plan = planPurchase(need, stock, pack)
  const had = !item.covered && item.quantity !== null ? item : null
  if (plan.covered) {
    return had
      ? { covered: false, quantity: had.quantity, unit: had.unit }
      : { covered: true, quantity: null, unit: null }
  }
  const kept = had ? (convertQuantity(had.quantity, had.unit, plan.unit) ?? 0) : 0
  return { covered: false, quantity: round(Math.max(plan.quantity, kept)), unit: plan.unit }
}

/**
 * The need a listed item already stands for, in `unit`. Items listed before
 * needs were tracked only know their amount to buy, which was the shortfall
 * after stock, so stock is added back to recover the need.
 */
function priorNeed(item: ListItemState, unit: string, stock: Amount | null): number {
  if (item.need_quantity !== null)
    return convertQuantity(item.need_quantity, item.need_unit, unit) ?? 0
  if (item.quantity !== null && !item.covered) {
    const have = stock ? (convertQuantity(stock.quantity, stock.unit, unit) ?? 0) : 0
    return (convertQuantity(item.quantity, countUnit(item.unit), unit) ?? 0) + have
  }
  return 0
}

function stateOf({ id: _id, ingredient_id: _ingredientId, ...state }: ListedItem): ListItemState {
  return state
}

function compatible(a: string | null, b: string | null): boolean {
  return convertQuantity(1, a, b) !== null
}
