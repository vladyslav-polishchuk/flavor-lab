import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { MEAL_PLAN_SELECT, nextPosition, toMealPlanEntry } from '../../utils/mealPlan'
import { mealPlanEntryCreateSchema } from '../../utils/schemas'

/** Add a dish (saved recipe or free-text note) to the end of a day's meal slot. */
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

  const { data, error } = await client
    .from('meal_plan_entries')
    .insert({
      house_id: house.id,
      date: body.date,
      meal: body.meal,
      recipe_id: body.recipeId ?? null,
      note: body.note ?? null,
      position: await nextPosition(client, house.id, body.date, body.meal),
    })
    .select(MEAL_PLAN_SELECT)
    .single()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return toMealPlanEntry(client, data)
})
