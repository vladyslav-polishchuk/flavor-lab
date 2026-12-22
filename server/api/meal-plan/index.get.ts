import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'
import { MEAL_PLAN_SELECT, toMealPlanEntry } from '../../utils/mealPlan'
import { mealPlanRangeSchema } from '../../utils/schemas'

/** Meal-plan entries of the active house for `?from=YYYY-MM-DD&to=YYYY-MM-DD` (inclusive). */
export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)
  const { from, to } = mealPlanRangeSchema.parse(getQuery(event))

  const { data, error } = await client
    .from('meal_plan_entries')
    .select(MEAL_PLAN_SELECT)
    .eq('house_id', house.id)
    .gte('date', from)
    .lte('date', to)
    .order('date', { ascending: true })
    .order('position', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return (data ?? []).map((row) => toMealPlanEntry(client, row))
})
