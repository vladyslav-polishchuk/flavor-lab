import type { SupabaseClient } from '@supabase/supabase-js'
import { convertibleCost } from './units'
import { resolveIngredient } from './ingredients'

export interface IngredientPriceInput {
  name: string
  price: number
  quantity?: number
  unit?: string | null
  // When the caller has already resolved the catalog ingredient, pass its id to
  // avoid a redundant lookup/insert.
  ingredientId?: string
}

/**
 * Set the typical price for an ingredient. Price now lives directly on the
 * `ingredients` row (single source of truth), so we resolve the ingredient by
 * name (creating it if needed) and update its `price` / `price_quantity` /
 * `price_unit` columns.
 *
 * Returns the resolved `ingredient_id`; throws an H3 error on failure.
 */
export async function upsertIngredientPrice(
  client: SupabaseClient,
  houseId: string,
  input: IngredientPriceInput,
): Promise<string> {
  const name = input.name.trim()
  if (!name) {
    throw createError({ statusCode: 400, statusMessage: 'Ingredient name is required' })
  }

  const ingredientId = input.ingredientId ?? (await resolveIngredient(client, houseId, name))

  const quantity = input.quantity && input.quantity > 0 ? input.quantity : 1
  const unit = input.unit?.trim() ? input.unit.trim() : null

  const { error } = await client
    .from('ingredients')
    .update({ price: input.price, price_quantity: quantity, price_unit: unit })
    .eq('id', ingredientId)
    .eq('house_id', houseId)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return ingredientId
}

export interface CatalogPrice {
  ingredientId: string
  price: number
  quantity: number
  unit: string | null
}

export interface RecipeIngredientLike {
  ingredientId: string | null
  quantity: number | null
  unit: string | null
}

/** Build a lookup of catalog prices keyed by canonical ingredient id. */
export function priceIndex(prices: CatalogPrice[]): Map<string, CatalogPrice> {
  const map = new Map<string, CatalogPrice>()
  for (const p of prices) {
    if (p?.ingredientId) map.set(p.ingredientId, p)
  }
  return map
}

/**
 * Cost of a single recipe ingredient given the catalog. Returns `null` when the
 * ingredient cannot be priced (no catalog entry, missing quantity, or units in
 * different dimensions, e.g. pieces vs grams). Units are converted on a merged
 * scale (see `server/utils/units.ts`), so 300 g at 10 per 1 kg yields 3.
 */
export function ingredientCost(
  ing: RecipeIngredientLike,
  index: Map<string, CatalogPrice>,
): number | null {
  if (!ing?.ingredientId) return null
  const entry = index.get(ing.ingredientId)
  if (!entry) return null

  const refQty = entry.quantity && entry.quantity > 0 ? entry.quantity : 1
  return convertibleCost(ing.quantity, ing.unit, entry.price, refQty, entry.unit)
}

/**
 * Estimated total cost of a recipe. `partial` is true when at least one
 * ingredient could not be priced, so the UI can mark the figure as approximate.
 */
export function estimateRecipeCost(
  ingredients: RecipeIngredientLike[],
  index: Map<string, CatalogPrice>,
): { total: number; partial: boolean; priced: number } {
  let total = 0
  let priced = 0
  let partial = false
  for (const ing of ingredients) {
    const cost = ingredientCost(ing, index)
    if (cost === null) {
      partial = true
    } else {
      total += cost
      priced += 1
    }
  }
  return { total, partial, priced }
}
