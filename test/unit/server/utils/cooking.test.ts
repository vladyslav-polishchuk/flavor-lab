import { describe, expect, it } from 'vitest'
import { canCookRecipe, cookCounts, stockIndex } from '~~/server/utils/cooking'

describe('canCookRecipe', () => {
  const stock = stockIndex([
    { id: 'flour', stock_quantity: 1, stock_unit: 'kg' },
    { id: 'eggs', stock_quantity: 2, stock_unit: 'pieces' },
    { id: 'salt', stock_quantity: 0, stock_unit: 'g' },
  ])

  it('is true when the pantry has enough of every ingredient', () => {
    const lines = [
      { ingredientId: 'flour', quantity: 500, unit: 'g' },
      { ingredientId: 'eggs', quantity: 2, unit: 'pieces' },
    ]

    expect(canCookRecipe(lines, stock)).toBe(true)
  })

  it('counts an ingredient listed without a unit ("2 eggs") in pieces', () => {
    expect(canCookRecipe([{ ingredientId: 'eggs', quantity: 2, unit: null }], stock)).toBe(true)
  })

  it('is false when the pantry is short of an ingredient', () => {
    expect(canCookRecipe([{ ingredientId: 'eggs', quantity: 3, unit: 'pieces' }], stock)).toBe(
      false,
    )
  })

  it('is false for an ingredient that is not in the pantry', () => {
    expect(canCookRecipe([{ ingredientId: 'milk', quantity: 1, unit: 'l' }], stock)).toBe(false)
  })

  it('is false when the pantry counts an ingredient in a unit the recipe cannot be compared with', () => {
    expect(canCookRecipe([{ ingredientId: 'eggs', quantity: 100, unit: 'g' }], stock)).toBe(false)
  })

  it('does not need unmeasured ingredients ("salt to taste") in stock', () => {
    expect(canCookRecipe([{ ingredientId: 'salt', quantity: null, unit: null }], stock)).toBe(true)
  })
})

describe('cookCounts', () => {
  it('counts every cooking of the recipe and those since the start of the month (UTC)', () => {
    const logs = [
      { recipe_id: 'chili', cooked_at: '2026-12-01T00:00:00Z' },
      { recipe_id: 'chili', cooked_at: '2026-12-27T19:00:00Z' },
      { recipe_id: 'chili', cooked_at: '2026-11-30T23:59:59Z' },
      { recipe_id: 'soup', cooked_at: '2026-12-20T12:00:00Z' },
    ]

    expect(cookCounts(logs, 'chili', new Date('2026-12-28T10:00:00Z'))).toEqual({
      total: 3,
      thisMonth: 2,
    })
  })
})
