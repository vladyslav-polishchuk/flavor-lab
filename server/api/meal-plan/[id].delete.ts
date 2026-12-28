import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { releaseLeftovers } from '../../utils/mealPlan'
import { mealPlanEntryDeleteSchema } from '../../utils/schemas'
import { requireRouterParam } from '../../utils/params'

/**
 * Remove an entry. When a dish cooked here has leftover meals, `?leftovers=keep`
 * (default) keeps them, the earliest becoming the cooking; `?leftovers=delete`
 * removes them as well.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = requireRouterParam(event, 'id')
  const { leftovers } = mealPlanEntryDeleteSchema.parse(getQuery(event))

  if (leftovers === 'keep') await releaseLeftovers(client, house.id, [id])

  // With `delete`, the leftovers go through the `leftover_of` cascade.
  const { error } = await client
    .from('meal_plan_entries')
    .delete()
    .eq('id', id)
    .eq('house_id', house.id)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return { ok: true }
})
