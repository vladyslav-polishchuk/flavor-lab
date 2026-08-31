import { getClient, requireUser } from '../../../../utils/db'

// Remove a member from a house, or leave it yourself. RLS allows this when the
// caller is an owner (removing anyone) or is the member being removed (leaving).
// We refuse to remove the last owner so the house always has one.
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const houseId = getRouterParam(event, 'id')
  const targetUserId = getRouterParam(event, 'userId')

  const { data: members, error: memErr } = await client
    .from('house_members')
    .select('user_id, role')
    .eq('house_id', houseId)
  if (memErr) throw createError({ statusCode: 500, statusMessage: memErr.message })

  const target = (members ?? []).find((m) => m.user_id === targetUserId)
  if (target?.role === 'owner') {
    const ownerCount = (members ?? []).filter((m) => m.role === 'owner').length
    if (ownerCount <= 1) {
      throw createError({
        statusCode: 400,
        statusMessage: 'A house must keep at least one owner. Assign another owner first.',
      })
    }
  }

  const { data, error } = await client
    .from('house_members')
    .delete()
    .eq('house_id', houseId)
    .eq('user_id', targetUserId)
    .select('user_id')
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) {
    throw createError({ statusCode: 403, statusMessage: 'Not allowed to remove this member.' })
  }

  return { ok: true }
})
