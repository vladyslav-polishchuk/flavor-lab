import { getClient, requireUser } from '../../../utils/db'
import { normalizeMealPortions } from '#shared/utils/mealPortions'

// House detail: name, the caller's role, the member list and (owners only) the
// active invite links.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const client = await getClient(event)
  const houseId = getRouterParam(event, 'id')

  const { data: house, error: houseErr } = await client
    .from('houses')
    .select('id, name, created_by, currency, meal_portions')
    .eq('id', houseId)
    .maybeSingle()
  if (houseErr) throw createError({ statusCode: 500, statusMessage: houseErr.message })
  if (!house) throw createError({ statusCode: 404, statusMessage: 'House not found' })

  const { data: members, error: memErr } = await client
    .from('house_members')
    .select('user_id, email, role, created_at')
    .eq('house_id', houseId)
    .order('created_at', { ascending: true })
  if (memErr) throw createError({ statusCode: 500, statusMessage: memErr.message })

  const myRole = members?.find((m) => m.user_id === user.id)?.role as
    | 'owner'
    | 'viewer'
    | undefined
  if (!myRole) throw createError({ statusCode: 403, statusMessage: 'Not a member of this house.' })

  // Invites are only visible to owners (enforced by RLS; viewers get []).
  const { data: rawInvites, error: invErr } = await client
    .from('house_invites')
    .select('id, role, token, expires_at, created_at')
    .eq('house_id', houseId)
    .order('created_at', { ascending: false })
  if (invErr) throw createError({ statusCode: 500, statusMessage: invErr.message })

  const origin = getRequestURL(event).origin
  const invites = (rawInvites ?? []).map((i) => ({
    id: i.id,
    role: i.role,
    expiresAt: i.expires_at,
    createdAt: i.created_at,
    expired: new Date(i.expires_at).getTime() < Date.now(),
    url: `${origin}/invite/${i.token}`,
  }))

  return {
    id: house.id,
    name: house.name,
    currency: house.currency ?? 'USD',
    mealPortions: normalizeMealPortions(house.meal_portions),
    isOwnHouse: house.created_by === user.id,
    myRole,
    members: (members ?? []).map((m) => ({
      userId: m.user_id,
      email: m.email,
      role: m.role,
      isMe: m.user_id === user.id,
    })),
    invites,
  }
})
