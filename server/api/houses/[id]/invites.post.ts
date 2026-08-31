import { randomBytes } from 'node:crypto'
import { getClient, requireUser } from '../../../utils/db'
import { createInviteSchema } from '../../../utils/schemas'

// Create a shareable invite link for a house with a given role. Owners only
// (enforced by the invites_insert RLS policy).
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const client = await getClient(event)
  const houseId = getRouterParam(event, 'id')
  const body = createInviteSchema.parse(await readBody(event))

  // Opaque, unguessable, URL-safe token generated entirely server-side.
  const token = randomBytes(24).toString('base64url')

  const { data, error } = await client
    .from('house_invites')
    .insert({
      house_id: houseId,
      role: body.role,
      token,
      created_by: user.id,
    })
    .select('id, role, token, expires_at, created_at')
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) {
    throw createError({ statusCode: 403, statusMessage: 'Only owners can create invites.' })
  }

  const origin = getRequestURL(event).origin
  return {
    id: data.id,
    role: data.role,
    expiresAt: data.expires_at,
    createdAt: data.created_at,
    expired: false,
    url: `${origin}/invite/${data.token}`,
  }
})
