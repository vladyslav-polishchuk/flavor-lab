import type { H3Event } from 'h3'
import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server'
import type { ReceiptItem } from './schemas'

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
 * Increment pantry stock for a set of items. Read-modify-write per item keeps
 * the logic simple and easy to follow for learning purposes. Names are matched
 * case-insensitively so "Milk" and "milk" don't create duplicates.
 */
export async function applyStock(
  event: H3Event,
  houseId: string,
  items: ReceiptItem[],
) {
  const client = await getClient(event)

  for (const item of items) {
    const name = item.name.trim()
    const addQty = typeof item.quantity === 'number' ? item.quantity : 1

    const { data: existing, error: selectError } = await client
      .from('stock_items')
      .select('id, quantity')
      .eq('house_id', houseId)
      .ilike('name', name)
      .maybeSingle()

    if (selectError) {
      throw createError({ statusCode: 500, statusMessage: selectError.message })
    }

    if (existing) {
      const nextQty = Number(existing.quantity ?? 0) + addQty
      const { error } = await client
        .from('stock_items')
        .update({ quantity: nextQty, updated_at: new Date().toISOString() })
        .eq('id', existing.id)
      if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    } else {
      const { error } = await client.from('stock_items').insert({
        house_id: houseId,
        name,
        quantity: addQty,
        unit: item.unit ?? null,
      })
      if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    }
  }
}
