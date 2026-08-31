import { getClient } from '../../utils/db'
import { acceptInviteSchema } from '../../utils/schemas'

// Public preview of an invite (no membership required yet) so the accept page
// can show which house you're joining and with what role.
export default defineEventHandler(async (event) => {
  const client = await getClient(event)
  const { token } = acceptInviteSchema.parse({ token: getRouterParam(event, 'token') })

  const { data, error } = await client.rpc('preview_house_invite', { _token: token })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  const row = Array.isArray(data) ? data[0] : data
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Invite not found' })

  return {
    houseName: row.house_name as string,
    role: row.role as 'owner' | 'viewer',
    valid: row.valid as boolean,
  }
})
