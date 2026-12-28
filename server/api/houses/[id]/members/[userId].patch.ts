import { getClient, requireUser } from '../../../../utils/db'
import { updateMemberRoleSchema } from '../../../../utils/schemas'
import { requireRouterParam } from '../../../../utils/params'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const houseId = requireRouterParam(event, 'id')
  const targetUserId = requireRouterParam(event, 'userId')
  const body = updateMemberRoleSchema.parse(await readBody(event))

  if (body.role === 'viewer') {
    const { data: owners, error: ownersErr } = await client
      .from('house_members')
      .select('user_id')
      .eq('house_id', houseId)
      .eq('role', 'owner')
    if (ownersErr) throw createError({ statusCode: 500, statusMessage: ownersErr.message })

    const isDemotingAnOwner = (owners ?? []).some((o) => o.user_id === targetUserId)
    if (isDemotingAnOwner && (owners ?? []).length <= 1) {
      throw createError({
        statusCode: 400,
        statusMessage: 'A house must keep at least one owner.',
      })
    }
  }

  const { data, error } = await client
    .from('house_members')
    .update({ role: body.role })
    .eq('house_id', houseId)
    .eq('user_id', targetUserId)
    .select('user_id, role')
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) {
    throw createError({ statusCode: 403, statusMessage: 'Only owners can change roles.' })
  }

  return data
})
