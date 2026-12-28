import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { mondayOf, repeatOnDays } from '../../utils/mealPlan'
import { generateListSchema } from '../../utils/schemas'
import { convertQuantity } from '../../utils/units'
import { countUnit, packOf, planPurchase, round, stockOf, type Amount } from '../../utils/purchase'

/**
 * Build a shopping list from the selected recipes, from everything planned
 * in a meal-plan date range (recipes plus single products such as snacks, each
 * once per day it shows on in the repeating two-week menu), or
 * from the picked snacks & treats of a range (its Snack & treat slot only):
 *  1. gather all ingredients of the chosen recipes (once per occurrence of a
 *     recipe id, so a dish planned twice is bought for twice; leftover meals
 *     of a dish cooked earlier don't count), plus the planned products as
 *     lines of their own
 *  2. merge them per canonical `ingredient_id`, summing quantities after
 *     converting compatible units (e.g. 200 g + 0.5 kg → 700 g): the *need*
 *  3. compare the need with pantry stock (see `planPurchase`): stock that
 *     covers it makes a `covered` item ("already at home", shown greyed out);
 *     otherwise the shortfall is rounded up to whole packs of the ingredient
 *     (15 ml of oil → one 500 ml bottle), or kept exact when it's sold loose
 * Every item keeps its need (`need_quantity`/`need_unit`) next to the amount to
 * buy (`quantity`/`unit`), so the list can show "1 × 500 ml · need 15 ml".
 *
 * In `replace` mode (default) the result replaces the recipe-generated items on
 * the list. In `append` mode it is added to the list instead: a product already
 * on the list (unchecked recipe item, same or convertible unit) gets the new
 * need added to its own and is planned again against current stock, so it can
 * move from "already at home" to "to buy" (never the other way round).
 *
 * Items bought for planned products remember the meal-plan weeks they are for
 * (`snack_weeks`), so the snack picker can tell what a week already has.
 *
 * Lines without a unit count as `pieces`. Lines of the same ingredient only
 * stay separate when their units cannot be converted into each other (e.g.
 * `pieces` vs `g`).
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const body = generateListSchema.parse(await readBody(event))

  let recipeIds: string[]
  // Products planned directly in the meal plan (e.g. 30 g of nuts as a
  // snack), with the week (its Monday) they are planned in.
  let productLines: Array<{
    ingredient_id: string
    quantity: number | null
    unit: string | null
    week: string
  }> = []
  if ('recipeIds' in body) {
    recipeIds = body.recipeIds
  } else {
    const range = 'mealPlan' in body ? body.mealPlan : body.snacks
    // The menu is stored as one two-week cycle: read it all, then lay it out
    // over the real days of the range.
    let query = client
      .from('meal_plan_entries')
      .select('date, recipe_id, ingredient_id, quantity, unit')
      .eq('house_id', house.id)
      // Leftovers are bought for once, where the dish is cooked.
      .is('leftover_of', null)
    if ('snacks' in body) query = query.eq('meal', 'snack')
    const { data, error: planErr } = await query
    if (planErr) throw createError({ statusCode: 500, statusMessage: planErr.message })
    let planned = repeatOnDays(data ?? [], range.from, range.to).map(({ row, date }) => ({
      ...row,
      date,
    }))
    // Snacks & treats: only the products and recipes that were picked.
    if ('snacks' in body) {
      const pickedProducts = new Set(body.snacks.ingredientIds)
      const pickedRecipes = new Set(body.snacks.recipeIds)
      planned = planned.filter((e) =>
        e.ingredient_id
          ? pickedProducts.has(e.ingredient_id)
          : e.recipe_id
            ? pickedRecipes.has(e.recipe_id)
            : false,
      )
    }
    recipeIds = planned.filter((e) => e.recipe_id).map((e) => e.recipe_id as string)
    productLines = planned
      .filter((e) => e.ingredient_id)
      .map((e) => ({
        ingredient_id: e.ingredient_id as string,
        quantity: e.quantity === null ? null : Number(e.quantity),
        unit: e.unit,
        week: mondayOf(e.date),
      }))
    if (recipeIds.length === 0 && productLines.length === 0) {
      throw createError({
        statusCode: 400,
        statusMessage:
          'snacks' in body
            ? 'None of these snacks or treats are planned in this period'
            : 'Nothing with ingredients is planned in this period',
      })
    }
  }

  // A recipe listed several times (e.g. planned for two dinners in the meal
  // plan) needs its ingredients once per occurrence.
  const occurrences = new Map<string, number>()
  for (const id of recipeIds) occurrences.set(id, (occurrences.get(id) ?? 0) + 1)

  let recipeLines: Array<{
    ingredient_id: string
    quantity: number | null
    unit: string | null
    recipe_id: string
  }> = []
  if (occurrences.size > 0) {
    const { data, error: ingErr } = await client
      .from('recipe_ingredients')
      .select('ingredient_id, quantity, unit, recipe_id')
      .in('recipe_id', [...occurrences.keys()])
    if (ingErr) throw createError({ statusCode: 500, statusMessage: ingErr.message })
    recipeLines = data ?? []
  }

  const ingredients: Array<{
    ingredient_id: string
    quantity: number | null
    unit: string | null
    times: number
    recipe_id: string | null
    week: string | null
  }> = [
    ...recipeLines.map((l) => ({ ...l, times: occurrences.get(l.recipe_id) ?? 1, week: null })),
    ...productLines.map((l) => ({ ...l, times: 1, recipe_id: null })),
  ]

  // Pantry stock and pack sizes live on the ingredient rows.
  const { data: catalog, error: stockErr } = await client
    .from('ingredients')
    .select('id, stock_quantity, stock_unit, pack_quantity, pack_unit')
    .eq('house_id', house.id)
  if (stockErr) throw createError({ statusCode: 500, statusMessage: stockErr.message })
  const catalogById = new Map<string, { stock: Amount | null; pack: Amount | null }>()
  for (const row of catalog ?? [])
    catalogById.set(row.id, { stock: stockOf(row), pack: packOf(row) })

  // `week`: the meal-plan week of a planned product (null for recipe lines).
  type Line = {
    quantity: number | null
    unit: string | null
    recipeId: string | null
    week: string | null
  }
  // Lines of one ingredient whose units are mutually convertible, plus the
  // recipes and snack weeks they come from (shown on the list as "for: …").
  type Group = {
    ingredientId: string
    lines: Line[]
    recipeIds: Set<string>
    snackWeeks: Set<string>
  }

  const compatible = (a: string | null, b: string | null) => convertQuantity(1, a, b) !== null

  // Group recipe lines per ingredient, then per convertible unit family.
  const groupsByIngredient = new Map<string, Group[]>()
  const unquantified = new Map<string, Line[]>()
  for (const ing of ingredients) {
    const times = ing.times
    const quantity = typeof ing.quantity === 'number' ? ing.quantity * times : null
    // Unmeasured lines keep their raw unit so they don't display as "pieces".
    const line: Line = {
      quantity,
      unit: quantity === null ? ing.unit?.trim() || null : countUnit(ing.unit),
      recipeId: ing.recipe_id,
      week: ing.week,
    }
    if (line.quantity === null) {
      const list = unquantified.get(ing.ingredient_id) ?? []
      list.push(line)
      unquantified.set(ing.ingredient_id, list)
      continue
    }
    const groups = groupsByIngredient.get(ing.ingredient_id) ?? []
    const group = groups.find((g) => compatible(line.unit, g.lines[0]!.unit))
    if (group) {
      group.lines.push(line)
      if (line.recipeId) group.recipeIds.add(line.recipeId)
      if (line.week) group.snackWeeks.add(line.week)
    } else {
      groups.push({
        ingredientId: ing.ingredient_id,
        lines: [line],
        recipeIds: recipeIdSet([line]),
        snackWeeks: weekSet([line]),
      })
    }
    groupsByIngredient.set(ing.ingredient_id, groups)
  }

  // Unquantified lines ("salt to taste") fold into an existing quantified
  // group of the same ingredient; only when there is none do they become their
  // own "just buy it" item.
  for (const [ingredientId, lines] of unquantified) {
    const existing = groupsByIngredient.get(ingredientId)
    if (existing) {
      // The recipe still needs this ingredient, so credit it on the item.
      for (const id of recipeIdSet(lines)) existing[0]!.recipeIds.add(id)
      for (const week of weekSet(lines)) existing[0]!.snackWeeks.add(week)
      continue
    }
    groupsByIngredient.set(ingredientId, [
      {
        ingredientId,
        lines: [lines[0]!],
        recipeIds: recipeIdSet(lines),
        snackWeeks: weekSet(lines),
      },
    ])
  }

  // The stored state of a list item, as read and as written.
  type ItemState = {
    quantity: number | null
    unit: string | null
    covered: boolean
    need_quantity: number | null
    need_unit: string | null
    recipe_ids: string[]
    snack_weeks: string[]
  }

  // Append mode: unchecked recipe items already on the list, per ingredient.
  // Checked items are bought (already counted in pantry stock) and manual items
  // are the user's own, so neither is merged into.
  type ExistingItem = ItemState & { id: string; ingredient_id: string }
  const existingByIngredient = new Map<string, ExistingItem[]>()
  if (body.mode === 'append') {
    const { data: existing, error: existErr } = await client
      .from('shopping_list_items')
      .select(
        'id, ingredient_id, quantity, unit, covered, need_quantity, need_unit, recipe_ids, snack_weeks',
      )
      .eq('house_id', house.id)
      .eq('source', 'recipe')
      .eq('checked', false)
    if (existErr) throw createError({ statusCode: 500, statusMessage: existErr.message })
    for (const item of existing ?? []) {
      const list = existingByIngredient.get(item.ingredient_id) ?? []
      list.push({
        ...item,
        quantity: numOrNull(item.quantity),
        need_quantity: numOrNull(item.need_quantity),
        recipe_ids: item.recipe_ids ?? [],
        snack_weeks: item.snack_weeks ?? [],
      })
      existingByIngredient.set(item.ingredient_id, list)
    }
  }
  // Pending changes to existing items, keyed by item id.
  const updates = new Map<string, ItemState>()
  const current = (item: ExistingItem): ItemState => updates.get(item.id) ?? item
  const mergedRecipeIds = (item: ExistingItem, ids: string[]) => [
    ...new Set([...current(item).recipe_ids, ...ids]),
  ]
  const mergedWeeks = (item: ExistingItem, weeks: string[]) =>
    [...new Set([...current(item).snack_weeks, ...weeks])].sort()

  const rows: Array<ItemState & { house_id: string; ingredient_id: string; source: string }> = []
  const addRow = (ingredientId: string, state: ItemState) =>
    rows.push({ house_id: house.id, ingredient_id: ingredientId, source: 'recipe', ...state })

  for (const groups of groupsByIngredient.values()) {
    for (const group of groups) {
      const { ingredientId, lines } = group
      const { stock, pack } = catalogById.get(ingredientId) ?? { stock: null, pack: null }
      const recipe_ids = [...group.recipeIds]
      const snack_weeks = [...group.snackWeeks].sort()
      const existing = existingByIngredient.get(ingredientId) ?? []

      // Unquantified-only group ("salt to taste"): any stock covers it,
      // otherwise buy one pack (or an unmeasured "just buy it" item).
      if (lines.every((l) => l.quantity === null)) {
        // Already on the list in some form: just credit the recipes there.
        const onList = existing[0]
        if (onList) {
          updates.set(onList.id, {
            ...current(onList),
            recipe_ids: mergedRecipeIds(onList, recipe_ids),
            snack_weeks: mergedWeeks(onList, snack_weeks),
          })
          continue
        }
        addRow(ingredientId, {
          covered: stock !== null,
          quantity: stock ? null : (pack?.quantity ?? null),
          unit: stock ? null : (pack?.unit ?? lines[0]!.unit),
          need_quantity: null,
          need_unit: null,
          recipe_ids,
          snack_weeks,
        })
        continue
      }

      // Express the need in the finest unit used (e.g. g over kg, tsp over
      // tbsp) so merged amounts stay whole numbers where possible.
      const unit = lines
        .map((l) => l.unit)
        .reduce((best, u) => ((convertQuantity(1, u, best) ?? 1) < 1 ? u : best))!

      let needed = 0
      for (const l of lines) needed += convertQuantity(l.quantity, l.unit, unit) ?? 0
      needed = round(needed)

      // Same product already on the list with a convertible (or no) amount:
      // its need grows by this one, and the total is planned again.
      const match = existing.find((e) => {
        const s = current(e)
        if (s.need_quantity !== null) return compatible(s.need_unit, unit)
        return s.quantity === null || compatible(s.unit, unit)
      })
      if (match) {
        const s = current(match)
        const need = { quantity: round(priorNeed(s, unit, stock) + needed), unit }
        const plan = planPurchase(need, stock, pack)
        // Never undo "buy anyway" or a raised amount: an item already to buy
        // keeps at least what it had.
        const had = !s.covered && s.quantity !== null ? s : null
        let next: Pick<ItemState, 'covered' | 'quantity' | 'unit'>
        if (plan.covered) {
          next = had
            ? { covered: false, quantity: had.quantity, unit: had.unit }
            : { covered: true, quantity: null, unit: null }
        } else {
          const kept = had ? (convertQuantity(had.quantity, had.unit, plan.unit) ?? 0) : 0
          next = { covered: false, quantity: round(Math.max(plan.quantity, kept)), unit: plan.unit }
        }
        updates.set(match.id, {
          ...next,
          need_quantity: need.quantity,
          need_unit: unit,
          recipe_ids: mergedRecipeIds(match, recipe_ids),
          snack_weeks: mergedWeeks(match, snack_weeks),
        })
        continue
      }

      const plan = planPurchase({ quantity: needed, unit }, stock, pack)
      addRow(ingredientId, {
        covered: plan.covered,
        quantity: plan.covered ? null : plan.quantity,
        unit: plan.covered ? null : plan.unit,
        need_quantity: needed,
        need_unit: unit,
        recipe_ids,
        snack_weeks,
      })
    }
  }

  if (body.mode === 'replace') {
    // Replace only the recipe-generated items; manually-added items (and their
    // checked/stock state) are preserved across regeneration.
    const { error: clearErr } = await client
      .from('shopping_list_items')
      .delete()
      .eq('house_id', house.id)
      .eq('source', 'recipe')
    if (clearErr) throw createError({ statusCode: 500, statusMessage: clearErr.message })
  }

  const results = await Promise.all(
    [...updates].map(([id, patch]) =>
      client.from('shopping_list_items').update(patch).eq('id', id).eq('house_id', house.id),
    ),
  )
  const updateErr = results.find((r) => r.error)?.error
  if (updateErr) throw createError({ statusCode: 500, statusMessage: updateErr.message })

  if (rows.length > 0) {
    const { error: insErr } = await client.from('shopping_list_items').insert(rows)
    if (insErr) throw createError({ statusCode: 500, statusMessage: insErr.message })
  }

  return {
    count: rows.length,
    updated: updates.size,
    covered: rows.filter((r) => r.covered).length,
  }
})

/**
 * The need an existing item already stands for, in `unit`. Items listed before
 * needs were tracked only know their amount to buy, which was the shortfall
 * after stock, so stock is added back to recover the need.
 */
function priorNeed(
  item: {
    need_quantity: number | null
    need_unit: string | null
    quantity: number | null
    unit: string | null
    covered: boolean
  },
  unit: string,
  stock: Amount | null,
): number {
  if (item.need_quantity !== null)
    return convertQuantity(item.need_quantity, item.need_unit, unit) ?? 0
  if (item.quantity !== null && !item.covered) {
    const have = stock ? (convertQuantity(stock.quantity, stock.unit, unit) ?? 0) : 0
    return (convertQuantity(item.quantity, countUnit(item.unit), unit) ?? 0) + have
  }
  return 0
}

/** Distinct meal-plan weeks of some lines (only planned products have one). */
function weekSet(lines: Array<{ week: string | null }>): Set<string> {
  return new Set(lines.map((l) => l.week).filter((w): w is string => !!w))
}

/** Distinct recipe ids of some lines (planned single products have none). */
function recipeIdSet(lines: Array<{ recipeId: string | null }>): Set<string> {
  return new Set(lines.map((l) => l.recipeId).filter((id): id is string => !!id))
}

function numOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value)
}
