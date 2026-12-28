import { describe, expect, it } from 'vitest'
import {
  MAX_MEAL_PLAN_DAYS,
  isoDateSchema,
  mealPlanEntryCreateSchema,
  mealPlanRangeSchema,
} from '~~/server/utils/schemas'

// Only the app's own rules are tested here, not Zod itself.

const RECIPE = '6f1c2b8e-3c1a-4c7e-9f60-0d6a8f4b2a11'
const PRODUCT = '0b7e4a52-91d3-4f1e-8c2a-5e9d7f3b6c20'
const COOKING = 'a3d5e7f9-1b2c-4d6e-8f0a-2c4e6a8b0d13'

describe('isoDateSchema', () => {
  it('accepts a real calendar day', () => {
    expect(isoDateSchema.safeParse('2028-02-29').success).toBe(true)
  })

  it.each(['2026-02-29', '2026-13-01', '2026-2-3', '28.12.2026'])('rejects %s', (value) => {
    expect(isoDateSchema.safeParse(value).success).toBe(false)
  })
})

describe('mealPlanRangeSchema', () => {
  it(`accepts a range of up to ${MAX_MEAL_PLAN_DAYS} days`, () => {
    expect(mealPlanRangeSchema.safeParse({ from: '2026-01-01', to: '2026-03-03' }).success).toBe(
      true,
    )
  })

  it(`rejects a range longer than ${MAX_MEAL_PLAN_DAYS} days`, () => {
    expect(mealPlanRangeSchema.safeParse({ from: '2026-01-01', to: '2026-03-04' }).success).toBe(
      false,
    )
  })

  it('rejects a range that ends before it starts', () => {
    expect(mealPlanRangeSchema.safeParse({ from: '2026-12-29', to: '2026-12-28' }).success).toBe(
      false,
    )
  })
})

describe('mealPlanEntryCreateSchema', () => {
  const slot = { date: '2026-12-28', meal: 'dinner' }

  it.each([
    ['a recipe', { recipeId: RECIPE, portions: 3 }],
    ['a product', { ingredientId: PRODUCT, quantity: 30, unit: 'g' }],
    ['leftovers', { leftoverOf: COOKING }],
  ])('accepts %s', (_, dish) => {
    expect(mealPlanEntryCreateSchema.safeParse({ ...slot, ...dish }).success).toBe(true)
  })

  it.each([
    ['nothing to eat', {}],
    ['a recipe and a product at once', { recipeId: RECIPE, ingredientId: PRODUCT }],
    ['a quantity for a recipe', { recipeId: RECIPE, quantity: 2 }],
    ['portions for a product', { ingredientId: PRODUCT, portions: 2 }],
  ])('rejects %s', (_, dish) => {
    expect(mealPlanEntryCreateSchema.safeParse({ ...slot, ...dish }).success).toBe(false)
  })
})
