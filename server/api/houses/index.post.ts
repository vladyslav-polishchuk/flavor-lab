import { getClient, requireUser } from '../../utils/db'
import { HOUSE_COOKIE } from '../../utils/house'
import { houseNameSchema } from '../../utils/schemas'

// Create a brand new house owned by the current user and make it active.
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const body = houseNameSchema.parse(await readBody(event))

  // Atomic create-house + first-owner membership (see create_house() in SQL).
  const { data: houseId, error } = await client.rpc('create_house', { _name: body.name })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  setCookie(event, HOUSE_COOKIE, houseId as string, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })

  return { id: houseId }
})
