import { describe, expect, it } from 'vitest'
import { CYCLE_START, cycleStartOf, fromCycleDate, toCycleDate } from '#shared/utils/mealCycle'

// 2026-12-28 is a Monday a whole number of fortnights after `CYCLE_START`:
// the first day of a round of the cycle.
const ROUND_START = '2026-12-28'

describe('toCycleDate', () => {
  it.each([
    [ROUND_START, CYCLE_START],
    ['2026-12-30', '2024-01-03'],
    ['2027-01-10', '2024-01-14'],
    ['2027-01-11', CYCLE_START],
  ])('shows %s as the stored day %s', (day, cycleDay) => {
    expect(toCycleDate(day)).toBe(cycleDay)
  })

  it('maps days before the stored cycle onto it too', () => {
    expect(toCycleDate('2023-12-31')).toBe('2024-01-14')
  })
})

describe('cycleStartOf', () => {
  it('is the Monday that starts the round a day falls in', () => {
    expect(cycleStartOf('2027-01-05')).toBe(ROUND_START)
    expect(cycleStartOf('2027-01-10')).toBe(ROUND_START)
    expect(cycleStartOf('2027-01-11')).toBe('2027-01-11')
  })
})

describe('fromCycleDate', () => {
  it('places a stored day in the round that holds the given day', () => {
    expect(fromCycleDate('2024-01-03', '2027-01-09')).toBe('2026-12-30')
  })

  it('takes every real day back to itself through its stored day', () => {
    for (let i = 0; i < 60; i++) {
      const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10)
      expect(fromCycleDate(toCycleDate(day), day)).toBe(day)
    }
  })
})
