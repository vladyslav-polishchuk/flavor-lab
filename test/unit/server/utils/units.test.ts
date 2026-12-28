import { describe, expect, it } from 'vitest'
import { convertQuantity, convertibleCost } from '~~/server/utils/units'

describe('convertQuantity', () => {
  it.each([
    [1.5, 'kg', 'g', 1500],
    [250, 'ml', 'l', 0.25],
    [1, 'tbsp', 'tsp', 3],
    [2, 'tsp', 'ml', 10],
    [3, 'pieces', 'pieces', 3],
  ])('converts %s %s to %s', (quantity, from, to, expected) => {
    expect(convertQuantity(quantity, from, to)).toBeCloseTo(expected)
  })

  it('treats grams and millilitres as one scale', () => {
    expect(convertQuantity(0.5, 'l', 'g')).toBe(500)
  })

  it('cannot convert between counts and measures', () => {
    expect(convertQuantity(2, 'pieces', 'g')).toBeNull()
  })

  it('cannot convert an unknown unit', () => {
    expect(convertQuantity(1, 'cup', 'ml')).toBeNull()
  })

  it('reads an amount without a unit as a count of pieces', () => {
    expect(convertQuantity(2, null, 'pieces')).toBe(2)
    expect(convertQuantity(2, 'pieces', undefined)).toBe(2)
    expect(convertQuantity(4, null, null)).toBe(4)
  })

  it('cannot convert an amount without a unit to a measure', () => {
    expect(convertQuantity(4, null, 'g')).toBeNull()
  })

  it.each([null, undefined, Number.NaN])('has no result for a missing quantity (%s)', (qty) => {
    expect(convertQuantity(qty, 'g', 'kg')).toBeNull()
  })
})

describe('convertibleCost', () => {
  it('prices an amount from a price for another amount and unit', () => {
    // 300 g at 10 per 1 kg
    expect(convertibleCost(300, 'g', 10, 1, 'kg')).toBeCloseTo(3)
  })

  it('prices amounts without units as counts of pieces', () => {
    // 3 at 6 per 2
    expect(convertibleCost(3, null, 6, 2, null)).toBeCloseTo(9)
    // 2 eggs at 3 per 10 pieces
    expect(convertibleCost(2, null, 3, 10, 'pieces')).toBeCloseTo(0.6)
  })

  it('reads a price without a positive reference amount as the price of one unit', () => {
    expect(convertibleCost(2, 'pieces', 4, 0, 'pieces')).toBeCloseTo(8)
  })

  it('cannot price an amount in a unit the price does not compare with', () => {
    expect(convertibleCost(2, 'pieces', 10, 1, 'kg')).toBeNull()
  })

  it('cannot price a missing amount', () => {
    expect(convertibleCost(null, 'g', 10, 1, 'kg')).toBeNull()
  })
})
