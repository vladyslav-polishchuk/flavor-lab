import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'

export default defineEventHandler(async (event) => {
  await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')

  // ingredients are removed automatically via ON DELETE CASCADE.
  const { error } = await client.from('recipes').delete().eq('id', id)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return { ok: true }
})
