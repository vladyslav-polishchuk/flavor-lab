import { getClient, requireUser } from '../../utils/db'
import { HOUSE_COOKIE } from '../../utils/house'
import { setActiveHouseSchema } from '../../utils/schemas'

// Switch the active house. We only accept a house the caller is a member of,
// then persist the choice in an httpOnly cookie the server reads on every
// subsequent request (see getActiveHouse).
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const client = await getClient(event)
  const { houseId } = setActiveHouseSchema.parse(await readBody(event))

  const { data: membership, error } = await client
    .from('house_members')
    .select('house_id')
    .eq('house_id', houseId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!membership) {
    throw createError({ statusCode: 403, statusMessage: 'You are not a member of this house.' })
  }

  setCookie(event, HOUSE_COOKIE, houseId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })

  return { activeHouseId: houseId }
})
