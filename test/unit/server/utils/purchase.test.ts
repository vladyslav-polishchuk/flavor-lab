import { describe, expect, it } from 'vitest'
import { buyAnyway, isRunningLow, planPurchase, type Amount } from '~~/server/utils/purchase'

const amount = (quantity: number, unit: string): Amount => ({ quantity, unit })

describe('planPurchase', () => {
  it('needs nothing bought when stock covers the need', () => {
    expect(planPurchase(amount(200, 'g'), amount(1, 'kg'), null)).toEqual({ covered: true })
  })

  it('rounds the shortfall up to whole packs, in the pack unit', () => {
    expect(planPurchase(amount(15, 'ml'), null, amount(500, 'ml'))).toEqual({
      covered: false,
      quantity: 500,
      unit: 'ml',
    })
    expect(planPurchase(amount(1200, 'g'), null, amount(1, 'kg'))).toEqual({
      covered: false,
      quantity: 2,
      unit: 'kg',
    })
  })

  it('buys exactly one pack for a need of exactly one pack', () => {
    expect(planPurchase(amount(1000, 'g'), null, amount(1, 'kg'))).toMatchObject({ quantity: 1 })
  })

  it('subtracts stock before rounding up', () => {
    expect(planPurchase(amount(700, 'g'), amount(300, 'g'), amount(500, 'g'))).toEqual({
      covered: false,
      quantity: 500,
      unit: 'g',
    })
  })

  it('buys the exact shortfall of a product sold loose, without floating-point noise', () => {
    expect(planPurchase(amount(0.7, 'kg'), amount(0.4, 'kg'), null)).toEqual({
      covered: false,
      quantity: 0.3,
      unit: 'kg',
    })
  })

  it('ignores stock in a unit the need cannot be compared with', () => {
    expect(planPurchase(amount(2, 'pieces'), amount(500, 'g'), null)).toEqual({
      covered: false,
      quantity: 2,
      unit: 'pieces',
    })
  })

  it('buys the exact shortfall when the pack unit cannot be compared with the need', () => {
    expect(planPurchase(amount(300, 'g'), null, amount(6, 'pieces'))).toEqual({
      covered: false,
      quantity: 300,
      unit: 'g',
    })
  })
})

describe('isRunningLow', () => {
  const bag = amount(1, 'kg')

  it('is false when plenty is left after cooking', () => {
    expect(isRunningLow(amount(100, 'g'), amount(1, 'kg'), bag)).toBe(false)
  })

  it('is true when less than a quarter of a pack would be left', () => {
    expect(isRunningLow(amount(800, 'g'), amount(1, 'kg'), bag)).toBe(true)
  })

  it('is true when stock has dropped below the need', () => {
    expect(isRunningLow(amount(200, 'g'), amount(100, 'g'), bag)).toBe(true)
  })

  it('for a loose product, is true when less than one more round of the need would be left', () => {
    expect(isRunningLow(amount(200, 'g'), amount(300, 'g'), null)).toBe(true)
    expect(isRunningLow(amount(200, 'g'), amount(500, 'g'), null)).toBe(false)
  })
})

describe('buyAnyway', () => {
  const bottle = amount(500, 'ml')

  it('buys the whole need in packs when the pantry is out of it', () => {
    expect(buyAnyway(amount(750, 'ml'), null, bottle)).toEqual({ quantity: 1000, unit: 'ml' })
  })

  it('buys the shortfall in packs when stock covers only part of the need', () => {
    expect(buyAnyway(amount(700, 'ml'), amount(300, 'ml'), bottle)).toEqual({
      quantity: 500,
      unit: 'ml',
    })
  })

  it('buys one pack when stock still covers the need', () => {
    expect(buyAnyway(amount(15, 'ml'), amount(400, 'ml'), bottle)).toEqual(bottle)
  })

  it('buys the need itself when stock covers it and the product is sold loose', () => {
    expect(buyAnyway(amount(200, 'g'), amount(1, 'kg'), null)).toEqual({ quantity: 200, unit: 'g' })
  })

  it('buys one pack of an item without a need', () => {
    expect(buyAnyway(null, null, amount(6, 'pieces'))).toEqual({ quantity: 6, unit: 'pieces' })
  })

  it('leaves the amount open without a need or a pack', () => {
    expect(buyAnyway(null, amount(1, 'kg'), null)).toEqual({ quantity: null, unit: null })
  })
})
