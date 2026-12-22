import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'

export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')

  const { error } = await client
    .from('meal_plan_entries')
    .delete()
    .eq('id', id)
    .eq('house_id', house.id)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return { ok: true }
})
