import { defaultPortions } from '#shared/utils/mealPortions'
import { toCycleDate } from '#shared/utils/mealCycle'
import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { defaultServing } from '../../utils/ingredients'
import {
  cookingEntryOf,
  nextPosition,
  normalizeBatch,
  readMealPlanEntry,
} from '../../utils/mealPlan'
import { mealPlanEntryCreateSchema } from '../../utils/schemas'

/**
 * Add a dish to the end of a day's meal slot (a real day: the dish goes on
 * that day of the repeating two-week menu, so it shows every two weeks): a saved recipe (cooked here),
 * leftovers of a dish cooked earlier, or a single product (e.g. a snack; its
 * serving size is used unless a quantity is given). A dish is for the house's
 * usual number of people for the slot unless `portions` says otherwise.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const body = mealPlanEntryCreateSchema.parse(await readBody(event))
  const date = toCycleDate(body.date)

  let recipeId = body.recipeId ?? null
  let leftoverOf: string | null = null
  if (body.recipeId) {
    // Friendly 404 for a recipe outside this house (RLS rejects it anyway).
    const { data: recipe } = await client
      .from('recipes')
      .select('id')
      .eq('id', body.recipeId)
      .eq('house_id', house.id)
      .maybeSingle()
    if (!recipe) throw createError({ statusCode: 404, statusMessage: 'Recipe not found' })
  }
  if (body.leftoverOf) {
    // Leftovers always point at the cooking, never at another leftover.
    const cook = await cookingEntryOf(client, house.id, body.leftoverOf)
    if (!cook?.recipe_id)
      throw createError({ statusCode: 404, statusMessage: 'Cooked dish not found' })
    recipeId = cook.recipe_id
    leftoverOf = cook.id
  }

  let amount: { quantity: number | null; unit: string | null } = { quantity: null, unit: null }
  if (body.ingredientId) {
    const { data: ing } = await client
      .from('ingredients')
      .select(
        'id, serving_quantity, serving_unit, pack_quantity, pack_unit, price, price_quantity, price_unit',
      )
      .eq('id', body.ingredientId)
      .eq('house_id', house.id)
      .maybeSingle()
    if (!ing) throw createError({ statusCode: 404, statusMessage: 'Ingredient not found' })
    amount = body.quantity
      ? { quantity: body.quantity, unit: body.unit ?? null }
      : defaultServing(ing)
  }

  const { data, error } = await client
    .from('meal_plan_entries')
    .insert({
      house_id: house.id,
      date,
      meal: body.meal,
      recipe_id: recipeId,
      ingredient_id: body.ingredientId ?? null,
      leftover_of: leftoverOf,
      portions: recipeId
        ? (body.portions ?? defaultPortions(house.mealPortions, date, body.meal))
        : null,
      quantity: amount.quantity,
      unit: amount.unit,
      position: await nextPosition(client, house.id, date, body.meal),
    })
    .select('id')
    .single()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  // Leftovers planned before the cooking take over the cooking.
  if (leftoverOf) await normalizeBatch(client, house.id, leftoverOf)

  return readMealPlanEntry(client, house, data.id, body.date)
})
