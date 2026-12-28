import type { SupabaseClient } from '@supabase/supabase-js'
import { convertibleCost } from './units'
import { INGREDIENT_CATEGORIES } from './schemas'
import { cleanTranslations } from './translations'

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

/**
 * Resolve recipe lines to catalog ids, in line order. A line that names an
 * existing ingredient by `ingredientId` is used as is, after checking that the
 * id belongs to this house (the `recipe_ingredients` RLS policies only look at
 * the recipe's house, not the ingredient's). A line without an id is a new
 * ingredient: it is resolved by name, creating the catalog row if needed.
 *
 * Validates every id before creating anything, so a bad id is rejected
 * without leaving new catalog rows behind.
 */
export async function resolveIngredientLines(
  client: SupabaseClient,
  houseId: string,
  lines: { ingredientId?: string | null; name: string }[],
): Promise<string[]> {
  const givenIds = [...new Set(lines.map((l) => l.ingredientId).filter((id): id is string => !!id))]
  if (givenIds.length > 0) {
    const { data, error } = await client
      .from('ingredients')
      .select('id')
      .eq('house_id', houseId)
      .in('id', givenIds)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    if ((data ?? []).length !== givenIds.length) {
      throw createError({ statusCode: 400, statusMessage: 'Unknown ingredient' })
    }
  }

  const byName = await resolveIngredients(
    client,
    houseId,
    lines.filter((l) => !l.ingredientId).map((l) => l.name),
  )
  return lines.map((l) => l.ingredientId || byName.get(l.name.trim().toLowerCase())!)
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

/** Columns to select when returning a combined ingredient (names, stock, price, pack, shelf life, category, snack facets). */
export const INGREDIENT_COLUMNS =
  'id, name, translations, stock_quantity, stock_unit, price, price_quantity, price_unit, pack_quantity, pack_unit, shelf_life_days, category, snack_kind, serving_quantity, serving_unit, icon, created_at'

/** Flatten a DB ingredient row to the camelCase shape the client expects. */
export function shapeIngredient(row: any) {
  return {
    id: row.id,
    // The name as first typed, and per language (see `useIngredientName`).
    name: row.name,
    translations: cleanTranslations(row.translations),
    stockQuantity: Number(row.stock_quantity ?? 0),
    stockUnit: row.stock_unit ?? null,
    price: row.price ?? null,
    priceQuantity: row.price_quantity ?? null,
    priceUnit: row.price_unit ?? null,
    // How it's sold: a pack the shopping list buys in whole; null = loose.
    packQuantity:
      row.pack_quantity === null || row.pack_quantity === undefined
        ? null
        : Number(row.pack_quantity),
    packUnit:
      row.pack_quantity === null || row.pack_quantity === undefined
        ? null
        : (row.pack_unit ?? 'pieces'),
    shelfLifeDays: row.shelf_life_days ?? null,
    category: (row.category ?? null) as string | null,
    snackKind: (row.snack_kind ?? null) as 'snack' | 'treat' | null,
    servingQuantity:
      row.serving_quantity === null || row.serving_quantity === undefined
        ? null
        : Number(row.serving_quantity),
    servingUnit: row.serving_unit ?? null,
    icon: row.icon ?? null,
    // What one planned serving costs (see `defaultServing`); null = can't price.
    servingCost: servingCost(row),
    createdAt: row.created_at,
  }
}

/**
 * Where a category comes on the shopping list: the order of
 * `INGREDIENT_CATEGORIES`, with uncategorized ("other") items last.
 */
export function categoryRank(category: string | null | undefined): number {
  const i = INGREDIENT_CATEGORIES.indexOf(category as any)
  return i === -1 ? INGREDIENT_CATEGORIES.length : i
}

/**
 * DB columns for the pack size in a create/patch body. Pack amount and unit
 * go together (a unitless pack is a count of pieces), and clearing the amount
 * makes the product loose again.
 */
export function packPatch(body: {
  packQuantity?: number | null
  packUnit?: string | null
}): Record<string, unknown> {
  if (body.packQuantity === undefined) {
    // A unit alone only means something next to an amount already stored.
    return body.packUnit ? { pack_unit: body.packUnit } : {}
  }
  if (body.packQuantity === null) return { pack_quantity: null, pack_unit: null }
  return { pack_quantity: body.packQuantity, pack_unit: body.packUnit || 'pieces' }
}

/**
 * DB columns for the Snack & Treat facets present in a create/patch body
 * (`undefined` = leave as is, `null` = clear).
 */
export function snackPatch(body: {
  snackKind?: 'snack' | 'treat' | null
  servingQuantity?: number | null
  servingUnit?: string | null
  icon?: string | null
}): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  if (body.snackKind !== undefined) patch.snack_kind = body.snackKind
  if (body.servingQuantity !== undefined) patch.serving_quantity = body.servingQuantity
  if (body.servingUnit !== undefined) patch.serving_unit = body.servingUnit ?? null
  if (body.icon !== undefined) patch.icon = body.icon
  return patch
}

/**
 * Default amount for a product entry: the ingredient's serving size, else one
 * pack of it (e.g. one 200 g pack), else one price reference amount, else
 * unmeasured.
 */
export function defaultServing(ing: {
  serving_quantity: number | null
  serving_unit: string | null
  pack_quantity?: number | null
  pack_unit?: string | null
  price: number | null
  price_quantity: number | null
  price_unit: string | null
}): { quantity: number | null; unit: string | null } {
  if (ing.serving_quantity && Number(ing.serving_quantity) > 0) {
    return { quantity: Number(ing.serving_quantity), unit: ing.serving_unit ?? null }
  }
  if (ing.pack_quantity && Number(ing.pack_quantity) > 0) {
    return { quantity: Number(ing.pack_quantity), unit: ing.pack_unit ?? null }
  }
  if (ing.price !== null && ing.price_quantity && Number(ing.price_quantity) > 0) {
    return { quantity: Number(ing.price_quantity), unit: ing.price_unit ?? null }
  }
  return { quantity: null, unit: null }
}

/** Estimated cost of one default serving of an ingredient row, or null. */
function servingCost(row: any): number | null {
  if (row.price === null || row.price === undefined) return null
  const { quantity, unit } = defaultServing(row)
  return convertibleCost(
    quantity,
    unit,
    Number(row.price),
    Number(row.price_quantity ?? 1),
    row.price_unit,
  )
}
