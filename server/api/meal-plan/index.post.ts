import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { defaultServing } from '../../utils/ingredients'
import { MEAL_PLAN_SELECT, nextPosition, toMealPlanEntry } from '../../utils/mealPlan'
import { mealPlanEntryCreateSchema } from '../../utils/schemas'

/**
 * Add a dish to the end of a day's meal slot: a saved recipe or a single
 * product (e.g. a snack; its serving size is used unless a quantity is given).
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const body = mealPlanEntryCreateSchema.parse(await readBody(event))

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

  let amount: { quantity: number | null; unit: string | null } = { quantity: null, unit: null }
  if (body.ingredientId) {
    const { data: ing } = await client
      .from('ingredients')
      .select('id, serving_quantity, serving_unit, pack_quantity, pack_unit, price, price_quantity, price_unit')
      .eq('id', body.ingredientId)
      .eq('house_id', house.id)
      .maybeSingle()
    if (!ing) throw createError({ statusCode: 404, statusMessage: 'Ingredient not found' })
    amount = body.quantity ? { quantity: body.quantity, unit: body.unit ?? null } : defaultServing(ing)
  }

  const { data, error } = await client
    .from('meal_plan_entries')
    .insert({
      house_id: house.id,
      date: body.date,
      meal: body.meal,
      recipe_id: body.recipeId ?? null,
      ingredient_id: body.ingredientId ?? null,
      quantity: amount.quantity,
      unit: amount.unit,
      position: await nextPosition(client, house.id, body.date, body.meal),
    })
    .select(MEAL_PLAN_SELECT)
    .single()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return toMealPlanEntry(client, data)
})
