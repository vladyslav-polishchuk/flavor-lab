import { describe, expect, it } from 'vitest'
import { DEFAULT_MEAL_PORTIONS } from '#shared/utils/mealPortions'
import { pickActiveHouse, type HouseMembership } from '~~/server/utils/activeHouse'

const USER = 'user-1'

const friendsHouse: HouseMembership = {
  house_id: 'friends-house',
  role: 'viewer',
  houses: { created_by: 'user-2', currency: 'EUR', meal_portions: null },
}
const ownHouse: HouseMembership = {
  house_id: 'own-house',
  role: 'owner',
  houses: { created_by: USER, currency: 'PLN', meal_portions: null },
}

describe('pickActiveHouse', () => {
  it('uses the requested house when the user is a member of it', () => {
    const house = pickActiveHouse([ownHouse, friendsHouse], {
      requestedId: 'friends-house',
      userId: USER,
    })

    expect(house).toMatchObject({ id: 'friends-house', role: 'viewer', currency: 'EUR' })
  })

  it('ignores a requested house the user is not a member of', () => {
    const house = pickActiveHouse([friendsHouse, ownHouse], {
      requestedId: 'strangers-house',
      userId: USER,
    })

    expect(house).toMatchObject({ id: 'own-house', role: 'owner' })
  })

  it("defaults to the user's own house over older memberships", () => {
    const house = pickActiveHouse([friendsHouse, ownHouse], {
      requestedId: undefined,
      userId: USER,
    })

    expect(house.id).toBe('own-house')
  })

  it('falls back to the oldest membership when the user owns no house', () => {
    const otherHouse = { ...friendsHouse, house_id: 'other-house' }

    const house = pickActiveHouse([friendsHouse, otherHouse], {
      requestedId: undefined,
      userId: USER,
    })

    expect(house.id).toBe('friends-house')
  })

  it('applies the default currency and meal portions to a house without settings', () => {
    const house = pickActiveHouse([{ house_id: 'new-house', role: 'owner', houses: null }], {
      requestedId: undefined,
      userId: USER,
    })

    expect(house).toEqual({
      id: 'new-house',
      role: 'owner',
      currency: 'USD',
      mealPortions: DEFAULT_MEAL_PORTIONS,
    })
  })
})
