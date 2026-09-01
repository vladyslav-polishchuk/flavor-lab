import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'

// Remove an ingredient price from the catalog (owner only).
export default defineEventHandler(async (event) => {
  await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')

  const { error } = await client.from('ingredient_prices').delete().eq('id', id)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { ok: true }
})
