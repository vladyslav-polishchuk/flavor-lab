import type { H3Event } from 'h3'
import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server'
import type { ReceiptItem } from './schemas'

/**
 * Returns the authenticated user or throws a 401. Every data route should call
 * this first so we never operate on behalf of an anonymous caller.
 */
export async function requireUser(event: H3Event) {
  const user = await serverSupabaseUser(event)
  if (!user) {
    throw createError({ statusCode: 401, statusMessage: 'Not authenticated' })
  }
  return user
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
  userId: string,
  items: ReceiptItem[],
) {
  const client = await getClient(event)

  for (const item of items) {
    const name = item.name.trim()
    const addQty = typeof item.quantity === 'number' ? item.quantity : 1

    const { data: existing, error: selectError } = await client
      .from('stock_items')
      .select('id, quantity')
      .eq('user_id', userId)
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
        user_id: userId,
        name,
        quantity: addQty,
        unit: item.unit ?? null,
      })
      if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    }
  }
}
