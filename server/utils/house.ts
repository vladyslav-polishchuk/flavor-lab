import type { H3Event } from 'h3'
import { getClient, requireUser } from './db'
import { pickActiveHouse, type ActiveHouse, type HouseMembership } from './activeHouse'

export const HOUSE_COOKIE = 'flavor-lab-house'

/**
 * Resolve the "active" house for the current request.
 *
 * The client stores the chosen house id in the `flavor-lab-house` cookie (set
 * via `POST /api/houses/active`); see `pickActiveHouse` for how it is checked
 * against the caller's memberships. A user without any house gets their
 * personal house created here.
 */
export async function getActiveHouse(event: H3Event): Promise<ActiveHouse> {
  const user = await requireUser(event)
  const client = await getClient(event)

  const { data: memberships, error } = await client
    .from('house_members')
    .select('house_id, role, created_at, houses(created_by, currency, meal_portions)')
    .order('created_at', { ascending: true })

  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  const [first, ...rest]: HouseMembership[] = memberships ?? []
  if (first) {
    return pickActiveHouse([first, ...rest], {
      requestedId: getCookie(event, HOUSE_COOKIE),
      userId: user.id,
    })
  }

  const { data: houseId, error: rpcError } = await client.rpc('ensure_personal_house')
  if (rpcError) {
    throw createError({ statusCode: 500, statusMessage: rpcError.message })
  }
  return pickActiveHouse(
    [{ house_id: houseId as string, role: 'owner', houses: { created_by: user.id } }],
    { requestedId: undefined, userId: user.id },
  )
}

/**
 * Like {@link getActiveHouse} but rejects viewers. Use on every mutating route
 * so read-only members get a clear 403 (RLS is the real enforcement, this just
 * makes the failure explicit and friendly).
 */
export async function requireOwnerHouse(event: H3Event): Promise<ActiveHouse> {
  const house = await getActiveHouse(event)
  if (house.role !== 'owner') {
    throw createError({
      statusCode: 403,
      statusMessage: 'Read-only access: viewers cannot modify this house.',
    })
  }
  return house
}
