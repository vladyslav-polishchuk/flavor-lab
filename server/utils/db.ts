import type { H3Event } from 'h3'
import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server'
import type { Database } from '#shared/types/database.types'

/**
 * `serverSupabaseUser` resolves the decoded JWT claims, where the user id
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

/**
 * RLS-scoped Supabase client for the current request. `Database` is passed
 * explicitly: the module's own default doesn't resolve when the app project
 * type-checks server handlers for `useFetch`, and the responses lose their types.
 */
export async function getClient(event: H3Event) {
  return await serverSupabaseClient<Database>(event)
}
