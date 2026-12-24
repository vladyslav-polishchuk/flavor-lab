import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { clearRange } from '../../utils/mealPlan'
import { mealPlanRangeSchema } from '../../utils/schemas'

/**
 * Clear every entry between `?from` and `?to` (inclusive). Leftover meals after
 * the range of a dish cooked inside it stay, the earliest becoming the cooking.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const { from, to } = mealPlanRangeSchema.parse(getQuery(event))

  await clearRange(client, house.id, from, to)

  return { ok: true }
})
