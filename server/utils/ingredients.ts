import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Find (or create) the canonical, house-scoped ingredient for a given name and
 * return its id. Names are matched case-insensitively (mirroring the
 * `ingredients (house_id, lower(name))` unique index), so "Eggs" and "eggs"
 * resolve to the same catalog row.
 *
 * Creating a row requires the caller to be a house owner (enforced by RLS);
 * callers that only need to *read* prices/stock never reach this helper.
 *
 * Note: `.ilike` is a case-insensitive pattern match, so a name containing
 * PostgREST wildcard characters (`%`, `_`) could match more broadly than
 * intended. Ingredient names are short, user-entered labels (not used to build
 * any query/file path), so this only affects catalog de-duplication, never
 * security; we escape the wildcards anyway to keep matching exact.
 */
export async function resolveIngredient(
  client: SupabaseClient,
  houseId: string,
  rawName: string,
): Promise<string> {
  const name = rawName.trim()
  if (!name) {
    throw createError({ statusCode: 400, statusMessage: 'Ingredient name is required' })
  }

  const pattern = escapeIlike(name)

  const existingId = await findIngredientId(client, houseId, pattern)
  if (existingId) return existingId

  const { data: created, error: insErr } = await client
    .from('ingredients')
    .insert({ house_id: houseId, name })
    .select('id')
    .single()

  if (insErr) {
    // A concurrent insert (or a case-only difference) may have created the row
    // between our lookup and insert; fall back to reading it.
    const retryId = await findIngredientId(client, houseId, pattern)
    if (retryId) return retryId
    throw createError({ statusCode: 500, statusMessage: insErr.message })
  }

  return created.id
}

/**
 * Resolve many names at once, returning a Map keyed by the trimmed, lowercased
 * name so callers can look up ids without re-trimming. De-duplicates first so
 * each distinct name is resolved a single time.
 */
export async function resolveIngredients(
  client: SupabaseClient,
  houseId: string,
  names: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  for (const raw of names) {
    const key = raw.trim().toLowerCase()
    if (!key || map.has(key)) continue
    map.set(key, await resolveIngredient(client, houseId, raw))
  }
  return map
}

async function findIngredientId(
  client: SupabaseClient,
  houseId: string,
  pattern: string,
): Promise<string | null> {
  const { data, error } = await client
    .from('ingredients')
    .select('id')
    .eq('house_id', houseId)
    .ilike('name', pattern)
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data?.id ?? null
}

/** Escape PostgREST `ilike` wildcards so the match is effectively exact. */
function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

/** Columns to select when returning a combined ingredient (stock + price + shelf life). */
export const INGREDIENT_COLUMNS =
  'id, name, stock_quantity, stock_unit, price, price_quantity, price_unit, shelf_life_days, created_at'

/** Flatten a DB ingredient row to the camelCase shape the client expects. */
export function shapeIngredient(row: any) {
  return {
    id: row.id,
    name: row.name,
    stockQuantity: Number(row.stock_quantity ?? 0),
    stockUnit: row.stock_unit ?? null,
    price: row.price ?? null,
    priceQuantity: row.price_quantity ?? null,
    priceUnit: row.price_unit ?? null,
    shelfLifeDays: row.shelf_life_days ?? null,
    createdAt: row.created_at,
  }
}
