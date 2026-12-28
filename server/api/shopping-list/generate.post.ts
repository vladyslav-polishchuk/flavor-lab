import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { mondayOf, repeatOnDays } from '../../utils/mealPlan'
import { generateListSchema } from '../../utils/schemas'
import { packOf, stockOf } from '../../utils/purchase'
import {
  planShoppingList,
  type ListedItem,
  type PantryState,
  type ProductLine,
  type RecipeLine,
} from '../../utils/shoppingList'

/**
 * Build a shopping list from the selected recipes, from everything planned
 * in a meal-plan date range (recipes plus single products such as snacks, each
 * once per day it shows on in the repeating two-week menu; leftover meals of a
 * dish cooked earlier don't count), or from the picked snacks & treats of a
 * range (its Snack & treat slot only). How planned dishes become items (merged
 * per ingredient, compared with pantry stock, rounded up to whole packs) is
 * `planShoppingList`; this route loads its inputs and stores the result.
 *
 * Every item keeps its need (`need_quantity`/`need_unit`) next to the amount to
 * buy (`quantity`/`unit`), so the list can show "1 × 500 ml · need 15 ml".
 *
 * In `replace` mode (default) the result replaces the recipe-generated items on
 * the list. In `append` mode it is added to the list instead, merging into the
 * same products already on it.
 *
 * Items bought for planned products remember the meal-plan weeks they are for
 * (`snack_weeks`), so the snack picker can tell what a week already has.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const body = generateListSchema.parse(await readBody(event))

  let recipeIds: string[]
  // Products planned directly in the meal plan (e.g. 30 g of nuts as a
  // snack), with the week (its Monday) they are planned in.
  let productLines: ProductLine[] = []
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

  let recipeLines: RecipeLine[] = []
  if (recipeIds.length > 0) {
    const { data, error: ingErr } = await client
      .from('recipe_ingredients')
      .select('ingredient_id, quantity, unit, recipe_id')
      .in('recipe_id', [...new Set(recipeIds)])
    if (ingErr) throw createError({ statusCode: 500, statusMessage: ingErr.message })
    recipeLines = data ?? []
  }

  const { data: catalog, error: stockErr } = await client
    .from('ingredients')
    .select('id, stock_quantity, stock_unit, pack_quantity, pack_unit')
    .eq('house_id', house.id)
  if (stockErr) throw createError({ statusCode: 500, statusMessage: stockErr.message })
  const pantry = new Map<string, PantryState>()
  for (const row of catalog ?? []) pantry.set(row.id, { stock: stockOf(row), pack: packOf(row) })

  // Append mode merges into the unchecked recipe items already on the list.
  // Checked items are bought (already counted in pantry stock) and manual items
  // are the user's own, so neither is merged into.
  const listed: ListedItem[] = []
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
      listed.push({
        ...item,
        quantity: numOrNull(item.quantity),
        need_quantity: numOrNull(item.need_quantity),
        recipe_ids: item.recipe_ids ?? [],
        snack_weeks: item.snack_weeks ?? [],
      })
    }
  }

  const { added, updated } = planShoppingList({
    recipeIds,
    recipeLines,
    products: productLines,
    pantry,
    listed,
  })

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
    [...updated].map(([id, patch]) =>
      client.from('shopping_list_items').update(patch).eq('id', id).eq('house_id', house.id),
    ),
  )
  const updateErr = results.find((r) => r.error)?.error
  if (updateErr) throw createError({ statusCode: 500, statusMessage: updateErr.message })

  if (added.length > 0) {
    const { error: insErr } = await client
      .from('shopping_list_items')
      .insert(added.map((item) => ({ ...item, house_id: house.id, source: 'recipe' })))
    if (insErr) throw createError({ statusCode: 500, statusMessage: insErr.message })
  }

  return {
    count: added.length,
    updated: updated.size,
    covered: added.filter((item) => item.covered).length,
  }
})

function numOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value)
}
