import type { H3Event } from 'h3'
import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server'
import type { ReceiptItem } from './schemas'
import { resolveIngredient } from './ingredients'

/**
 * Returns the authenticated user or throws a 401. Every data route should call
 * this first so we never operate on behalf of an anonymous caller.
 *
 * Note: `serverSupabaseUser` resolves the decoded JWT claims, where the user id
 * lives under `sub` (there is no top-level `id`). We normalize the shape here so
 * callers can rely on `user.id`, and we fail closed if `sub` is ever missing.
 */
export async function requireUser(event: H3Event) {
  const claims = await serverSupabaseUser(event)
  const id = (claims as { sub?: string } | null)?.sub
  if (!id) {
    throw createError({ statusCode: 401, statusMessage: 'Not authenticated' })
  }
  return { ...claims, id }
}

/** RLS-scoped Supabase client for the current request. */
export async function getClient(event: H3Event) {
  return await serverSupabaseClient(event)
}

/**
 * Increment pantry stock for a set of items. Stock lives on the ingredient row
 * now, so each item's name is resolved to a canonical ingredient (creating it
 * if needed) and its `stock_quantity` is incremented in place (read-modify-write
 * keeps the logic simple and easy to follow).
 */
export async function applyStock(
  event: H3Event,
  houseId: string,
  items: ReceiptItem[],
) {
  const client = await getClient(event)

  for (const item of items) {
    const addQty = typeof item.quantity === 'number' ? item.quantity : 1
    const ingredientId = await resolveIngredient(client, houseId, item.name)

    const { data: existing, error: selectError } = await client
      .from('ingredients')
      .select('stock_quantity, stock_unit')
      .eq('id', ingredientId)
      .eq('house_id', houseId)
      .maybeSingle()

    if (selectError) {
      throw createError({ statusCode: 500, statusMessage: selectError.message })
    }

    const nextQty = Number(existing?.stock_quantity ?? 0) + addQty
    // Keep the existing stock unit if set; otherwise adopt the receipt's unit.
    const nextUnit = existing?.stock_unit ?? item.unit ?? null

    const { error } = await client
      .from('ingredients')
      .update({ stock_quantity: nextQty, stock_unit: nextUnit })
      .eq('id', ingredientId)
      .eq('house_id', houseId)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  }
}
