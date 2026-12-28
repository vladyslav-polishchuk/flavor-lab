import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MEAL_PORTIONS,
  compareSlots,
  defaultPortions,
  normalizeMealPortions,
  type MealPortions,
} from '#shared/utils/mealPortions'

describe('normalizeMealPortions', () => {
  it('keeps valid settings', () => {
    const portions: MealPortions = {
      weekday: { breakfast: 1, lunch: 1, dinner: 2 },
      weekend: { breakfast: 3, lunch: 3, dinner: 50 },
    }

    expect(normalizeMealPortions(portions)).toEqual(portions)
  })

  it('replaces missing and invalid values with the defaults', () => {
    const stored = { weekday: { breakfast: 0, lunch: 1.5, dinner: 3 }, weekend: { lunch: 51 } }

    expect(normalizeMealPortions(stored)).toEqual({
      weekday: { breakfast: 2, lunch: 2, dinner: 3 },
      weekend: { breakfast: 2, lunch: 2, dinner: 2 },
    })
  })

  it.each([null, undefined, 'four'])('falls back to the defaults for %s', (stored) => {
    expect(normalizeMealPortions(stored)).toEqual(DEFAULT_MEAL_PORTIONS)
  })
})

describe('defaultPortions', () => {
  const portions: MealPortions = {
    weekday: { breakfast: 1, lunch: 1, dinner: 2 },
    weekend: { breakfast: 3, lunch: 3, dinner: 4 },
  }

  it.each([
    ['2026-12-28', 'lunch', 1], // Monday
    ['2027-01-01', 'dinner', 2], // Friday
    ['2027-01-02', 'lunch', 3], // Saturday
    ['2027-01-03', 'breakfast', 3], // Sunday
  ])('on %s, %s is for %i', (date, meal, expected) => {
    expect(defaultPortions(portions, date, meal)).toBe(expected)
  })

  it('serves snacks to as many people as dinner', () => {
    expect(defaultPortions(portions, '2026-12-28', 'snack')).toBe(2)
    expect(defaultPortions(portions, '2027-01-03', 'snack')).toBe(4)
  })
})

describe('compareSlots', () => {
  it('orders slots by day, then meal, then position within the meal', () => {
    const tueBreakfast = { date: '2026-12-29', meal: 'breakfast' }
    const monSnack = { date: '2026-12-28', meal: 'snack' }
    const monLunchSecond = { date: '2026-12-28', meal: 'lunch', position: 1 }
    const monDinner = { date: '2026-12-28', meal: 'dinner' }
    const monLunchFirst = { date: '2026-12-28', meal: 'lunch', position: 0 }

    const sorted = [tueBreakfast, monSnack, monLunchSecond, monDinner, monLunchFirst].sort(
      compareSlots,
    )

    expect(sorted).toEqual([monLunchFirst, monLunchSecond, monDinner, monSnack, tueBreakfast])
  })
})
