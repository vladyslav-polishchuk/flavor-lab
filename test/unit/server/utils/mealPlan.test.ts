import { describe, expect, it } from 'vitest'
import {
  cycleDatesIn,
  handOverLeftovers,
  mondayOf,
  moveCookingToEarliest,
  onDay,
  repeatOnDays,
  type BatchMeal,
} from '~~/server/utils/mealPlan'

// 2026-12-28 is a Monday that starts a round of the two-week cycle, so it
// shows the cycle's first stored day, 2024-01-01.

describe('repeatOnDays', () => {
  it('shows every stored entry on each real day that maps onto its cycle day, in day order', () => {
    const monday = { id: 'porridge', date: '2024-01-01' }
    const tuesday = { id: 'soup', date: '2024-01-02' }

    expect(repeatOnDays([tuesday, monday], '2026-12-28', '2027-01-11')).toEqual([
      { row: monday, date: '2026-12-28' },
      { row: tuesday, date: '2026-12-29' },
      { row: monday, date: '2027-01-11' },
    ])
  })
})

describe('cycleDatesIn', () => {
  it('lists the cycle days that a range of real days shows', () => {
    expect(cycleDatesIn('2026-12-28', '2026-12-30')).toEqual([
      '2024-01-01',
      '2024-01-02',
      '2024-01-03',
    ])
  })

  it('lists each cycle day once for ranges longer than the cycle', () => {
    const dates = cycleDatesIn('2026-12-28', '2027-02-28')

    expect(dates).toHaveLength(14)
    expect(new Set(dates).size).toBe(14)
  })
})

describe('onDay', () => {
  it('moves an entry to a real day, keeping how long after its cooking it is eaten', () => {
    const leftover = {
      date: '2024-01-02',
      leftoverOf: { id: 'chili', date: '2024-01-01', meal: 'dinner' as const },
    }

    expect(onDay(leftover, '2026-12-29')).toEqual({
      date: '2026-12-29',
      leftoverOf: { id: 'chili', date: '2026-12-28', meal: 'dinner' },
    })
  })
})

describe('mondayOf', () => {
  it.each([
    ['2026-12-28', '2026-12-28'],
    ['2026-12-31', '2026-12-28'],
    ['2027-01-03', '2026-12-28'],
  ])('puts %s in the week of %s', (day, monday) => {
    expect(mondayOf(day)).toBe(monday)
  })
})

const meal = (id: string, date: string, slot: string, position = 0): BatchMeal => ({
  id,
  date,
  meal: slot,
  position,
})

describe('moveCookingToEarliest', () => {
  it('makes a leftover planned before the cooking the new cooking', () => {
    const cooking = meal('cooking', '2026-12-29', 'dinner')
    const earlier = meal('earlier', '2026-12-28', 'dinner')
    const later = meal('later', '2026-12-30', 'lunch')

    expect(moveCookingToEarliest([cooking, earlier, later], 'cooking')).toEqual({
      cookId: 'earlier',
      leftoverIds: ['cooking', 'later'],
    })
  })

  it('moves the cooking to an earlier meal of the same day', () => {
    const cooking = meal('cooking', '2026-12-28', 'dinner')
    const lunch = meal('lunch', '2026-12-28', 'lunch')

    expect(moveCookingToEarliest([cooking, lunch], 'cooking')).toEqual({
      cookId: 'lunch',
      leftoverIds: ['cooking'],
    })
  })

  it('changes nothing when the cooking already comes first', () => {
    const cooking = meal('cooking', '2026-12-28', 'dinner')
    const later = meal('later', '2026-12-29', 'lunch')

    expect(moveCookingToEarliest([later, cooking], 'cooking')).toBeNull()
  })

  it('keeps the cooking when a leftover shares its slot', () => {
    const cooking = meal('cooking', '2026-12-28', 'dinner')
    const sameSlot = meal('same-slot', '2026-12-28', 'dinner')

    expect(moveCookingToEarliest([sameSlot, cooking], 'cooking')).toBeNull()
  })
})

describe('handOverLeftovers', () => {
  const leftoverOf = (cookId: string, m: BatchMeal) => ({ ...m, leftover_of: cookId })

  it('makes the earliest remaining leftover of a deleted cooking the new cooking', () => {
    const wednesday = leftoverOf('chili', meal('wed', '2026-12-30', 'lunch'))
    const tuesday = leftoverOf('chili', meal('tue', '2026-12-29', 'dinner'))

    expect(handOverLeftovers(['chili'], [wednesday, tuesday])).toEqual([
      { cookId: 'tue', leftoverIds: ['wed'] },
    ])
  })

  it('skips leftovers that are deleted too', () => {
    const tuesday = leftoverOf('chili', meal('tue', '2026-12-29', 'dinner'))
    const wednesday = leftoverOf('chili', meal('wed', '2026-12-30', 'lunch'))

    expect(handOverLeftovers(['chili', 'tue'], [tuesday, wednesday])).toEqual([
      { cookId: 'wed', leftoverIds: [] },
    ])
  })

  it('hands each deleted batch over on its own', () => {
    const chili = leftoverOf('chili', meal('chili-tue', '2026-12-29', 'dinner'))
    const soup = leftoverOf('soup', meal('soup-tue', '2026-12-29', 'lunch'))

    expect(handOverLeftovers(['chili', 'soup'], [chili, soup])).toEqual([
      { cookId: 'chili-tue', leftoverIds: [] },
      { cookId: 'soup-tue', leftoverIds: [] },
    ])
  })

  it('leaves leftovers of cookings that stay alone', () => {
    const tuesday = leftoverOf('chili', meal('tue', '2026-12-29', 'dinner'))

    expect(handOverLeftovers(['soup'], [tuesday])).toEqual([])
  })
})
