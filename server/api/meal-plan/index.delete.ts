import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { mealPlanRangeSchema } from '../../utils/schemas'

/** Clear every entry between `?from` and `?to` (inclusive). */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const { from, to } = mealPlanRangeSchema.parse(getQuery(event))

  const { error } = await client
    .from('meal_plan_entries')
    .delete()
    .eq('house_id', house.id)
    .gte('date', from)
    .lte('date', to)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return { ok: true }
})
