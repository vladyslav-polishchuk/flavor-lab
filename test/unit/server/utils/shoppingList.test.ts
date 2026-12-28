import { describe, expect, it } from 'vitest'
import {
  planShoppingList,
  type ListedItem,
  type PantryState,
  type ProductLine,
  type RecipeLine,
  type ShoppingListInput,
  type ShoppingListPlan,
} from '~~/server/utils/shoppingList'

function plan(input: Partial<ShoppingListInput>): ShoppingListPlan {
  return planShoppingList({
    recipeIds: [],
    recipeLines: [],
    products: [],
    pantry: new Map(),
    listed: [],
    ...input,
  })
}

const uses = (
  recipe_id: string,
  ingredient_id: string,
  quantity: number | null,
  unit: string | null,
): RecipeLine => ({ recipe_id, ingredient_id, quantity, unit })

const snack = (
  ingredient_id: string,
  quantity: number,
  unit: string,
  week: string,
): ProductLine => ({
  ingredient_id,
  quantity,
  unit,
  week,
})

const pantry = (byIngredient: Record<string, Partial<PantryState>>) =>
  new Map(
    Object.entries(byIngredient).map(([id, state]) => [id, { stock: null, pack: null, ...state }]),
  )

const listedItem = (
  item: Pick<ListedItem, 'id' | 'ingredient_id'> & Partial<ListedItem>,
): ListedItem => ({
  quantity: null,
  unit: null,
  covered: false,
  need_quantity: null,
  need_unit: null,
  recipe_ids: [],
  snack_weeks: [],
  ...item,
})

describe('planShoppingList', () => {
  describe('on a fresh list', () => {
    it('lists every ingredient of the planned recipes with what they need', () => {
      const { added, updated } = plan({
        recipeIds: ['chili'],
        recipeLines: [uses('chili', 'beans', 400, 'g'), uses('chili', 'onion', 2, null)],
      })

      expect(added).toEqual([
        {
          ingredient_id: 'beans',
          covered: false,
          quantity: 400,
          unit: 'g',
          need_quantity: 400,
          need_unit: 'g',
          recipe_ids: ['chili'],
          snack_weeks: [],
        },
        {
          ingredient_id: 'onion',
          covered: false,
          quantity: 2,
          unit: 'pieces',
          need_quantity: 2,
          need_unit: 'pieces',
          recipe_ids: ['chili'],
          snack_weeks: [],
        },
      ])
      expect(updated.size).toBe(0)
    })

    it('buys for a recipe once per time it is planned', () => {
      const { added } = plan({
        recipeIds: ['chili', 'chili'],
        recipeLines: [uses('chili', 'beans', 400, 'g')],
      })

      expect(added).toMatchObject([{ need_quantity: 800, quantity: 800, unit: 'g' }])
    })

    it('merges convertible amounts of an ingredient into its finest unit', () => {
      const { added } = plan({
        recipeIds: ['bread', 'pancakes'],
        recipeLines: [uses('bread', 'flour', 0.5, 'kg'), uses('pancakes', 'flour', 200, 'g')],
      })

      expect(added).toMatchObject([
        { need_quantity: 700, need_unit: 'g', recipe_ids: ['bread', 'pancakes'] },
      ])
    })

    it('keeps amounts whose units do not convert as separate items', () => {
      const { added } = plan({
        recipeIds: ['omelette', 'cake'],
        recipeLines: [uses('omelette', 'eggs', 3, 'pieces'), uses('cake', 'eggs', 100, 'g')],
      })

      expect(added).toMatchObject([
        { ingredient_id: 'eggs', need_quantity: 3, need_unit: 'pieces' },
        { ingredient_id: 'eggs', need_quantity: 100, need_unit: 'g' },
      ])
    })

    it('folds an unmeasured line into the measured item of the same ingredient', () => {
      const { added } = plan({
        recipeIds: ['soup', 'salad'],
        recipeLines: [uses('soup', 'salt', 5, 'g'), uses('salad', 'salt', null, null)],
      })

      expect(added).toMatchObject([
        { ingredient_id: 'salt', need_quantity: 5, need_unit: 'g', recipe_ids: ['soup', 'salad'] },
      ])
    })

    it('lists an ingredient covered by pantry stock as already at home, keeping its need', () => {
      const { added } = plan({
        recipeIds: ['chili'],
        recipeLines: [uses('chili', 'beans', 400, 'g')],
        pantry: pantry({ beans: { stock: { quantity: 1, unit: 'kg' } } }),
      })

      expect(added).toMatchObject([
        { covered: true, quantity: null, unit: null, need_quantity: 400, need_unit: 'g' },
      ])
    })

    it('buys the shortfall after stock in whole packs', () => {
      const { added } = plan({
        recipeIds: ['salad'],
        recipeLines: [uses('salad', 'oil', 30, 'ml')],
        pantry: pantry({
          oil: { stock: { quantity: 20, unit: 'ml' }, pack: { quantity: 500, unit: 'ml' } },
        }),
      })

      expect(added).toMatchObject([
        { covered: false, quantity: 500, unit: 'ml', need_quantity: 30, need_unit: 'ml' },
      ])
    })

    describe('an ingredient used only unmeasured ("to taste")', () => {
      const toTaste = { recipeIds: ['soup'], recipeLines: [uses('soup', 'pepper', null, 'tsp')] }

      it('is already at home when there is any stock of it', () => {
        const { added } = plan({
          ...toTaste,
          pantry: pantry({ pepper: { stock: { quantity: 10, unit: 'g' } } }),
        })

        expect(added).toMatchObject([{ covered: true, quantity: null, need_quantity: null }])
      })

      it('is bought as one pack when out of stock', () => {
        const { added } = plan({
          ...toTaste,
          pantry: pantry({ pepper: { pack: { quantity: 50, unit: 'g' } } }),
        })

        expect(added).toMatchObject([{ covered: false, quantity: 50, unit: 'g' }])
      })

      it('is an unmeasured item in its own unit when sold loose', () => {
        const { added } = plan(toTaste)

        expect(added).toMatchObject([{ covered: false, quantity: null, unit: 'tsp' }])
      })
    })

    it('buys planned products, remembering the weeks they are for', () => {
      const { added } = plan({
        products: [
          snack('nuts', 30, 'g', '2026-12-28'),
          snack('nuts', 30, 'g', '2026-12-21'),
          snack('nuts', 30, 'g', '2026-12-21'),
        ],
      })

      expect(added).toMatchObject([
        {
          need_quantity: 90,
          need_unit: 'g',
          recipe_ids: [],
          snack_weeks: ['2026-12-21', '2026-12-28'],
        },
      ])
    })
  })

  describe('appending to items already on the list', () => {
    it('adds the new need to the same product and plans the total again', () => {
      const { added, updated } = plan({
        recipeIds: ['tacos'],
        recipeLines: [uses('tacos', 'beans', 400, 'g')],
        listed: [
          listedItem({
            id: 'item-1',
            ingredient_id: 'beans',
            quantity: 400,
            unit: 'g',
            need_quantity: 400,
            need_unit: 'g',
            recipe_ids: ['chili'],
          }),
        ],
      })

      expect(added).toEqual([])
      expect(updated.get('item-1')).toEqual({
        covered: false,
        quantity: 800,
        unit: 'g',
        need_quantity: 800,
        need_unit: 'g',
        recipe_ids: ['chili', 'tacos'],
        snack_weeks: [],
      })
    })

    it('moves an item from already at home to buy when stock no longer covers the total', () => {
      const { updated } = plan({
        recipeIds: ['tacos'],
        recipeLines: [uses('tacos', 'beans', 400, 'g')],
        pantry: pantry({ beans: { stock: { quantity: 600, unit: 'g' } } }),
        listed: [
          listedItem({
            id: 'item-1',
            ingredient_id: 'beans',
            covered: true,
            need_quantity: 400,
            need_unit: 'g',
          }),
        ],
      })

      expect(updated.get('item-1')).toMatchObject({
        covered: false,
        quantity: 200,
        unit: 'g',
        need_quantity: 800,
      })
    })

    it('never moves an item that is to buy back to already at home', () => {
      // The user chose to buy butter although the pantry had enough.
      const { updated } = plan({
        recipeIds: ['cookies'],
        recipeLines: [uses('cookies', 'butter', 100, 'g')],
        pantry: pantry({ butter: { stock: { quantity: 1, unit: 'kg' } } }),
        listed: [
          listedItem({
            id: 'item-1',
            ingredient_id: 'butter',
            quantity: 250,
            unit: 'g',
            need_quantity: 100,
            need_unit: 'g',
          }),
        ],
      })

      expect(updated.get('item-1')).toMatchObject({
        covered: false,
        quantity: 250,
        unit: 'g',
        need_quantity: 200,
      })
    })

    it('keeps an amount the user raised above what the total needs', () => {
      const { updated } = plan({
        recipeIds: ['bread'],
        recipeLines: [uses('bread', 'flour', 200, 'g')],
        listed: [
          listedItem({
            id: 'item-1',
            ingredient_id: 'flour',
            quantity: 2,
            unit: 'kg',
            need_quantity: 300,
            need_unit: 'g',
          }),
        ],
      })

      expect(updated.get('item-1')).toMatchObject({ quantity: 2000, unit: 'g', need_quantity: 500 })
    })

    it('recovers the need of an item listed before needs were tracked from its amount and stock', () => {
      // Listed as "buy 300 g" while 200 g were in stock: it stood for a 500 g need.
      const { updated } = plan({
        recipeIds: ['pasta'],
        recipeLines: [uses('pasta', 'cheese', 100, 'g')],
        pantry: pantry({ cheese: { stock: { quantity: 200, unit: 'g' } } }),
        listed: [listedItem({ id: 'item-1', ingredient_id: 'cheese', quantity: 300, unit: 'g' })],
      })

      expect(updated.get('item-1')).toMatchObject({
        covered: false,
        quantity: 400,
        unit: 'g',
        need_quantity: 600,
      })
    })

    it('adds a separate item when the listed amount does not convert to the new one', () => {
      const listed = listedItem({
        id: 'item-1',
        ingredient_id: 'eggs',
        quantity: 6,
        unit: 'pieces',
        need_quantity: 6,
        need_unit: 'pieces',
      })

      const { added, updated } = plan({
        recipeIds: ['cake'],
        recipeLines: [uses('cake', 'eggs', 100, 'g')],
        listed: [listed],
      })

      expect(added).toMatchObject([{ ingredient_id: 'eggs', need_quantity: 100, need_unit: 'g' }])
      expect(updated.size).toBe(0)
    })

    it('only notes the new recipe on a listed item when the new line is unmeasured', () => {
      const { added, updated } = plan({
        recipeIds: ['salad'],
        recipeLines: [uses('salad', 'salt', null, null)],
        listed: [
          listedItem({
            id: 'item-1',
            ingredient_id: 'salt',
            quantity: 1,
            unit: 'kg',
            recipe_ids: ['soup'],
          }),
        ],
      })

      expect(added).toEqual([])
      expect(updated.get('item-1')).toEqual({
        covered: false,
        quantity: 1,
        unit: 'kg',
        need_quantity: null,
        need_unit: null,
        recipe_ids: ['soup', 'salad'],
        snack_weeks: [],
      })
    })
  })
})
