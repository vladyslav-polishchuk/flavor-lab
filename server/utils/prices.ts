import type { SupabaseClient } from '@supabase/supabase-js'
import { convertibleCost } from './units'

export interface IngredientPriceInput {
  name: string
  price: number
  quantity?: number
  unit?: string | null
}

/**
 * Upsert a single ingredient price for a house, matching case-insensitively on
 * name. We cannot use PostgREST's `onConflict` here because uniqueness is
 * enforced by an expression index (`house_id, lower(name)`), which onConflict
 * does not support — so we look up an existing row first and update or insert.
 *
 * Returns nothing; throws an H3 error on failure.
 */
export async function upsertIngredientPrice(
  client: SupabaseClient,
  houseId: string,
  input: IngredientPriceInput,
): Promise<void> {
  const name = input.name.trim()
  if (!name) return

  const quantity = input.quantity && input.quantity > 0 ? input.quantity : 1
  const unit = input.unit?.trim() ? input.unit.trim() : null

  // Find an existing catalog row for this name (case-insensitive) in the house.
  const { data: existing, error: findErr } = await client
    .from('ingredient_prices')
    .select('id')
    .eq('house_id', houseId)
    .ilike('name', name)
    .maybeSingle()
  if (findErr) throw createError({ statusCode: 500, statusMessage: findErr.message })

  if (existing) {
    const { error } = await client
      .from('ingredient_prices')
      .update({ price: input.price, quantity, unit, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    return
  }

  const { error } = await client.from('ingredient_prices').insert({
    house_id: houseId,
    name,
    price: input.price,
    quantity,
    unit,
    updated_at: new Date().toISOString(),
  })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
}

export interface CatalogPrice {
  name: string
  price: number
  quantity: number
  unit: string | null
}

export interface RecipeIngredientLike {
  name: string | null
  quantity: number | null
  unit: string | null
}

/** Build a case-insensitive lookup of catalog prices keyed by ingredient name. */
export function priceIndex(prices: CatalogPrice[]): Map<string, CatalogPrice> {
  const map = new Map<string, CatalogPrice>()
  for (const p of prices) {
    if (p?.name) map.set(p.name.trim().toLowerCase(), p)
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
  if (!ing?.name) return null
  const entry = index.get(ing.name.trim().toLowerCase())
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
