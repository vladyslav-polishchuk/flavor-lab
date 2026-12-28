import { normalizeMealPortions, type MealPortions } from '#shared/utils/mealPortions'

export type HouseRole = 'owner' | 'viewer'

/** The house a request works in, and the caller's role there. */
export interface ActiveHouse {
  id: string
  role: HouseRole
  currency: string
  /** Who usually eats which meal (defaults for new meal-plan entries). */
  mealPortions: MealPortions
}

/** One of the caller's `house_members` rows, with its house joined. */
export interface HouseMembership {
  house_id: string
  role: string
  houses: {
    created_by?: string | null
    currency?: string | null
    meal_portions?: unknown
  } | null
}

const DEFAULT_CURRENCY = 'USD'

/**
 * The house to work in, among the caller's memberships (oldest first, at
 * least one): the requested one (the house picked in the app), else the
 * caller's own house, else the oldest membership.
 *
 * The requested id comes from a cookie the client controls, so it is only
 * honoured when it names one of the caller's memberships: a tampered cookie
 * can never reach a house the caller isn't part of.
 */
export function pickActiveHouse(
  memberships: readonly [HouseMembership, ...HouseMembership[]],
  { requestedId, userId }: { requestedId: string | undefined; userId: string },
): ActiveHouse {
  const chosen =
    memberships.find((m) => m.house_id === requestedId) ??
    memberships.find((m) => m.houses?.created_by === userId) ??
    memberships[0]

  return {
    id: chosen.house_id,
    role: chosen.role as HouseRole,
    currency: chosen.houses?.currency ?? DEFAULT_CURRENCY,
    mealPortions: normalizeMealPortions(chosen.houses?.meal_portions),
  }
}
