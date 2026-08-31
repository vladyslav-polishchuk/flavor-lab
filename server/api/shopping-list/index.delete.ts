import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'

export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)

  const { error } = await client
    .from('shopping_list_items')
    .delete()
    .eq('house_id', house.id)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { ok: true }
})
