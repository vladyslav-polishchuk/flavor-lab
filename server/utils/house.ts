import type { H3Event } from 'h3'
import { getClient, requireUser } from './db'
import { normalizeMealPortions, type MealPortions } from '#shared/utils/mealPortions'

export const HOUSE_COOKIE = 'flavor-lab-house'

export type HouseRole = 'owner' | 'viewer'

export interface ActiveHouse {
  id: string
  role: HouseRole
  currency: string
  /** Who usually eats which meal (defaults for new meal-plan entries). */
  mealPortions: MealPortions
}

/**
 * Resolve the "active" house for the current request.
 *
 * The client stores the chosen house id in the `flavor-lab-house` cookie (set
 * via `POST /api/houses/active`). We only ever trust it after confirming the
 * caller is actually a member of that house, so a tampered cookie can never
 * grant access to a house the user isn't part of. When the cookie is missing
 * or invalid we fall back to the user's own house, then any membership.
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

  let rows = memberships ?? []

  // Defensive: ensure the user always has at least one house to work with.
  if (rows.length === 0) {
    const { data: hid, error: rpcError } = await client.rpc('ensure_personal_house')
    if (rpcError) {
      throw createError({ statusCode: 500, statusMessage: rpcError.message })
    }
    rows = [
      {
        house_id: hid as string,
        role: 'owner',
        houses: { created_by: user.id, currency: 'USD' } as any,
      },
    ]
  }

  // The cookie is validated against membership below, so it's safe to read.
  const requested = getCookie(event, HOUSE_COOKIE)

  const chosen =
    rows.find((m) => m.house_id === requested) ??
    rows.find((m: any) => m.houses?.created_by === user.id) ??
    rows[0]

  return {
    id: chosen.house_id,
    role: chosen.role as HouseRole,
    currency: (chosen as any).houses?.currency ?? 'USD',
    mealPortions: normalizeMealPortions((chosen as any).houses?.meal_portions),
  }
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
