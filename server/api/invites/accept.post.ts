import { getClient, requireUser } from '../../utils/db'
import { HOUSE_COOKIE } from '../../utils/house'
import { acceptInviteSchema } from '../../utils/schemas'

// Accept an invite: adds the current user to the invite's house with its role
// (see accept_house_invite() in SQL), then makes that house active.
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const { token } = acceptInviteSchema.parse(await readBody(event))

  const { data: houseId, error } = await client.rpc('accept_house_invite', { _token: token })
  if (error) {
    // The SQL function raises friendly messages (expired / not found).
    throw createError({ statusCode: 400, statusMessage: error.message })
  }

  setCookie(event, HOUSE_COOKIE, houseId as string, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })

  return { houseId }
})
