import { describe, expect, it } from 'vitest'
import { estimateRecipeCost, priceIndex, type CatalogPrice } from '~~/server/utils/prices'

const catalog = priceIndex([
  { ingredientId: 'flour', price: 4, quantity: 1, unit: 'kg' },
  { ingredientId: 'eggs', price: 3, quantity: 10, unit: 'pieces' },
] satisfies CatalogPrice[])

describe('estimateRecipeCost', () => {
  it('sums the cost of every ingredient from its catalog price, converting units', () => {
    const cost = estimateRecipeCost(
      [
        { ingredientId: 'flour', quantity: 500, unit: 'g' },
        { ingredientId: 'eggs', quantity: 2, unit: 'pieces' },
      ],
      catalog,
    )

    expect(cost.total).toBeCloseTo(2.6)
    expect(cost).toMatchObject({ partial: false, priced: 2 })
  })

  it('marks the estimate partial when some ingredients cannot be priced', () => {
    const cost = estimateRecipeCost(
      [
        { ingredientId: 'flour', quantity: 250, unit: 'g' },
        { ingredientId: 'saffron', quantity: 1, unit: 'g' }, // no price
        { ingredientId: 'eggs', quantity: 100, unit: 'g' }, // priced per piece
        { ingredientId: 'flour', quantity: null, unit: null }, // unmeasured
        { ingredientId: null, quantity: 2, unit: 'g' },
      ],
      catalog,
    )

    expect(cost.total).toBeCloseTo(1)
    expect(cost).toMatchObject({ partial: true, priced: 1 })
  })
})
