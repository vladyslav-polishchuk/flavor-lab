import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'
import { MEAL_PLAN_SELECT, onDay, repeatOnDays, toMealPlanEntries } from '../../utils/mealPlan'
import { mealPlanRangeSchema } from '../../utils/schemas'

/**
 * The active house's menu on the real days `?from=YYYY-MM-DD&to=YYYY-MM-DD`
 * (inclusive). The menu is a two-week cycle that repeats forever, so an entry
 * shows on every day of the range that maps onto its cycle day, keeping its
 * id: a range longer than two weeks lists the same entry more than once.
 */
export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)
  const { from, to } = mealPlanRangeSchema.parse(getQuery(event))

  // The whole cycle is at most 14 days of entries.
  const { data, error } = await client
    .from('meal_plan_entries')
    .select(MEAL_PLAN_SELECT)
    .eq('house_id', house.id)
    .order('date', { ascending: true })
    .order('position', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  const cycle = await toMealPlanEntries(client, house, data ?? [])
  return repeatOnDays(cycle, from, to).map(({ row, date }) => onDay(row, date))
})
