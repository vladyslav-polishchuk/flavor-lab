import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { generateListSchema } from '../../utils/schemas'
import { convertQuantity } from '../../utils/units'

/**
 * Build a shopping list from the selected recipes, or from everything planned
 * in a meal-plan date range (recipes plus single products such as snacks):
 *  1. gather all ingredients of the chosen recipes (once per occurrence of a
 *     recipe id, so a dish planned twice is bought for twice), plus the
 *     planned products as lines of their own
 *  2. merge them per canonical `ingredient_id`, summing quantities after
 *     converting compatible units (e.g. 200 g + 0.5 kg → 700 g)
 *  3. subtract whatever is already in the pantry (converted to the same unit)
 *  4. keep only what is still needed
 * In `replace` mode (default) the result replaces the recipe-generated items on
 * the list. In `append` mode it is added to the list instead: an amount for a
 * product already on the list (unchecked, same or convertible unit) is added to
 * that item rather than listed twice. Pantry stock is then only subtracted for
 * products not on the list yet, since the existing item was already computed
 * net of stock.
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
  // Products planned directly in the meal plan (e.g. 30 g of nuts as a snack).
  let productLines: Array<{ ingredient_id: string; quantity: number | null; unit: string | null }> = []
  if ('recipeIds' in body) {
    recipeIds = body.recipeIds
  } else {
    const { data: planned, error: planErr } = await client
      .from('meal_plan_entries')
      .select('recipe_id, ingredient_id, quantity, unit')
      .eq('house_id', house.id)
      .gte('date', body.mealPlan.from)
      .lte('date', body.mealPlan.to)
    if (planErr) throw createError({ statusCode: 500, statusMessage: planErr.message })
    recipeIds = (planned ?? []).filter((e) => e.recipe_id).map((e) => e.recipe_id as string)
    productLines = (planned ?? [])
      .filter((e) => e.ingredient_id)
      .map((e) => ({
        ingredient_id: e.ingredient_id as string,
        quantity: e.quantity === null ? null : Number(e.quantity),
        unit: e.unit,
      }))
    if (recipeIds.length === 0 && productLines.length === 0) {
      throw createError({ statusCode: 400, statusMessage: 'Nothing with ingredients is planned in this period' })
    }
  }

  // A recipe listed several times (e.g. planned for two dinners in the meal
  // plan) needs its ingredients once per occurrence.
  const occurrences = new Map<string, number>()
  for (const id of recipeIds) occurrences.set(id, (occurrences.get(id) ?? 0) + 1)

  let recipeLines: Array<{ ingredient_id: string; quantity: number | null; unit: string | null; recipe_id: string }> = []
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
  }> = [
    ...recipeLines.map((l) => ({ ...l, times: occurrences.get(l.recipe_id) ?? 1 })),
    ...productLines.map((l) => ({ ...l, times: 1, recipe_id: null })),
  ]

  // Pantry stock now lives on the ingredient rows.
  const { data: stock, error: stockErr } = await client
    .from('ingredients')
    .select('id, stock_quantity, stock_unit')
    .eq('house_id', house.id)
  if (stockErr) throw createError({ statusCode: 500, statusMessage: stockErr.message })

  type Line = { quantity: number | null; unit: string | null; recipeId: string | null }
  // Lines of one ingredient whose units are mutually convertible, plus the
  // recipes they come from (shown on the list as "for: …").
  type Group = { ingredientId: string; lines: Line[]; recipeIds: Set<string> }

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
    } else {
      groups.push({ ingredientId: ing.ingredient_id, lines: [line], recipeIds: recipeIdSet([line]) })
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
      continue
    }
    groupsByIngredient.set(ingredientId, [{ ingredientId, lines: [lines[0]!], recipeIds: recipeIdSet(lines) }])
  }

  // Append mode: unchecked recipe items already on the list, per ingredient.
  // Checked items are bought (already counted in pantry stock) and manual items
  // are the user's own, so neither is merged into.
  type ExistingItem = { id: string; ingredient_id: string; quantity: number | null; unit: string | null; recipe_ids: string[] }
  const existingByIngredient = new Map<string, ExistingItem[]>()
  if (body.mode === 'append') {
    const { data: existing, error: existErr } = await client
      .from('shopping_list_items')
      .select('id, ingredient_id, quantity, unit, recipe_ids')
      .eq('house_id', house.id)
      .eq('source', 'recipe')
      .eq('checked', false)
    if (existErr) throw createError({ statusCode: 500, statusMessage: existErr.message })
    for (const item of existing ?? []) {
      const list = existingByIngredient.get(item.ingredient_id) ?? []
      list.push({ ...item, quantity: item.quantity === null ? null : Number(item.quantity), recipe_ids: item.recipe_ids ?? [] })
      existingByIngredient.set(item.ingredient_id, list)
    }
  }
  // Pending changes to existing items, keyed by item id.
  const updates = new Map<string, { quantity: number | null; unit: string | null; recipe_ids: string[] }>()
  const mergedRecipeIds = (item: ExistingItem, ids: string[]) => [
    ...new Set([...(updates.get(item.id)?.recipe_ids ?? item.recipe_ids), ...ids]),
  ]

  const stockMap = new Map<string, { quantity: number; unit: string | null }>()
  for (const s of stock ?? []) {
    stockMap.set(s.id, { quantity: Number(s.stock_quantity ?? 0), unit: countUnit(s.stock_unit) })
  }

  const rows: Array<{
    house_id: string
    ingredient_id: string
    quantity: number | null
    unit: string | null
    source: string
    recipe_ids: string[]
  }> = []
  for (const groups of groupsByIngredient.values()) {
    for (const group of groups) {
      const { ingredientId, lines } = group
      const s = stockMap.get(ingredientId)
      const recipe_ids = [...group.recipeIds]
      const existing = existingByIngredient.get(ingredientId) ?? []

      // Unquantified-only group: add only if we have none in stock.
      if (lines.every((l) => l.quantity === null)) {
        // Already on the list in some form: just credit the recipes there.
        const onList = existing[0]
        if (onList) {
          const current = updates.get(onList.id) ?? onList
          updates.set(onList.id, { quantity: current.quantity, unit: current.unit, recipe_ids: mergedRecipeIds(onList, recipe_ids) })
          continue
        }
        if (!s || s.quantity <= 0)
          rows.push({
            house_id: house.id,
            ingredient_id: ingredientId,
            quantity: null,
            unit: lines[0]!.unit,
            source: 'recipe',
            recipe_ids,
          })
        continue
      }

      // Express the total in the finest unit used (e.g. g over kg, tsp over
      // tbsp) so merged amounts stay whole numbers where possible.
      const unit = lines
        .map((l) => l.unit)
        .reduce((best, u) => ((convertQuantity(1, u, best) ?? 1) < 1 ? u : best))

      let needed = 0
      for (const l of lines) needed += convertQuantity(l.quantity, l.unit, unit) ?? 0

      // Same product already on the list with a measured, convertible amount:
      // stock was subtracted when that item was made, so add the full need.
      const match = existing.find((e) => e.quantity !== null && compatible(unit, e.unit))
      if (match) {
        const current = updates.get(match.id) ?? match
        const added = convertQuantity(needed, unit, current.unit) ?? 0
        updates.set(match.id, {
          quantity: round((current.quantity ?? 0) + added),
          unit: current.unit,
          recipe_ids: mergedRecipeIds(match, recipe_ids),
        })
        continue
      }

      // Pantry stock in an incompatible unit can't be compared: treat as none.
      const have = s ? convertQuantity(s.quantity, s.unit, unit) ?? 0 : 0
      const remaining = round(needed - have)
      if (remaining > 0) {
        // An unmeasured item of it ("salt") becomes this measured one.
        const vague = existing.find((e) => e.quantity === null && !updates.has(e.id))
        if (vague) {
          updates.set(vague.id, { quantity: remaining, unit, recipe_ids: mergedRecipeIds(vague, recipe_ids) })
          continue
        }
        rows.push({ house_id: house.id, ingredient_id: ingredientId, quantity: remaining, unit, source: 'recipe', recipe_ids })
      }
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

  return { count: rows.length, updated: updates.size }
})

/**
 * A quantity without a unit is a plain count ("2 eggs"), so treat it as
 * `pieces`; otherwise "Eggs 2" and "Eggs 3 pieces" could never be merged.
 */
function countUnit(unit: string | null | undefined): string {
  return unit?.trim() || 'pieces'
}

/** Distinct recipe ids of some lines (planned single products have none). */
function recipeIdSet(lines: Array<{ recipeId: string | null }>): Set<string> {
  return new Set(lines.map((l) => l.recipeId).filter((id): id is string => !!id))
}

/** Trim floating-point noise from unit conversions (e.g. 0.1 + 0.2). */
function round(value: number): number {
  return Math.round(value * 1000) / 1000
}
