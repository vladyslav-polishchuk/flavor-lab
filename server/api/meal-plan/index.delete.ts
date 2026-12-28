import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { clearRange } from '../../utils/mealPlan'
import { mealPlanRangeSchema } from '../../utils/schemas'

/**
 * Clear the menu on the cycle days that the real days `?from` to `?to`
 * (inclusive) show: two weeks or more clear the whole menu. Leftover meals on
 * other days of a dish cooked on these days stay, the earliest becoming the
 * cooking.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const { from, to } = mealPlanRangeSchema.parse(getQuery(event))

  await clearRange(client, house.id, from, to)

  return { ok: true }
})
