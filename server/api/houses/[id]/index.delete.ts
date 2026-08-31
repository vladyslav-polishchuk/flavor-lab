import { getClient, requireUser } from '../../../utils/db'

// Delete a house (and all its data via ON DELETE CASCADE). Owners only (RLS).
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const houseId = getRouterParam(event, 'id')

  const { data, error } = await client
    .from('houses')
    .delete()
    .eq('id', houseId)
    .select('id')
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) {
    throw createError({ statusCode: 403, statusMessage: 'Only owners can delete this house.' })
  }

  return { ok: true }
})
