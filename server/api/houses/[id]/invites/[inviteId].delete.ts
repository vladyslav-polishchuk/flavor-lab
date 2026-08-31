import { getClient, requireUser } from '../../../../utils/db'

// Revoke (delete) an invite link. Owners only (RLS).
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const houseId = getRouterParam(event, 'id')
  const inviteId = getRouterParam(event, 'inviteId')

  const { data, error } = await client
    .from('house_invites')
    .delete()
    .eq('id', inviteId)
    .eq('house_id', houseId)
    .select('id')
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) {
    throw createError({ statusCode: 403, statusMessage: 'Only owners can revoke invites.' })
  }

  return { ok: true }
})
