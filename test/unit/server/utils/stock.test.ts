import { describe, expect, it } from 'vitest'
import { addToStock, takeFromStock } from '~~/server/utils/stock'

describe('addToStock', () => {
  it('adds the amount converted to the stock unit', () => {
    expect(addToStock({ quantity: 1, unit: 'kg' }, { quantity: 500, unit: 'g' })).toEqual({
      quantity: 1.5,
      unit: 'kg',
    })
  })

  it('takes on the amount unit when the stock has none yet', () => {
    expect(addToStock({ quantity: 0, unit: null }, { quantity: 2, unit: 'l' })).toEqual({
      quantity: 2,
      unit: 'l',
    })
  })

  it('cannot add an amount whose unit does not compare with the stock', () => {
    expect(addToStock({ quantity: 500, unit: 'g' }, { quantity: 6, unit: 'pieces' })).toBeNull()
  })
})

describe('takeFromStock', () => {
  it('takes the amount converted to the stock unit', () => {
    expect(takeFromStock({ quantity: 1, unit: 'kg' }, { quantity: 250, unit: 'g' })).toEqual({
      quantity: 0.75,
      unit: 'kg',
    })
  })

  it('never goes below zero', () => {
    expect(takeFromStock({ quantity: 100, unit: 'g' }, { quantity: 0.5, unit: 'kg' })).toEqual({
      quantity: 0,
      unit: 'g',
    })
  })

  it('takes an amount without a unit ("2 eggs") from stock counted in pieces', () => {
    expect(takeFromStock({ quantity: 6, unit: 'pieces' }, { quantity: 2, unit: null })).toEqual({
      quantity: 4,
      unit: 'pieces',
    })
  })

  it('cannot take an amount whose unit does not compare with the stock', () => {
    expect(takeFromStock({ quantity: 6, unit: 'pieces' }, { quantity: 100, unit: 'g' })).toBeNull()
  })
})
