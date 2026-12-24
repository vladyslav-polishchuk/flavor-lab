import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { LOCALE_CODES, type NameTranslations } from '#shared/utils/locales'
import { generateJson, geminiConfigured } from './gemini'

// Ingredient names are free text typed in any of the app's languages; each
// ingredient keeps its name per language in `ingredients.translations` (see
// the migration). Missing languages are filled in here by the AI, never
// replacing one already set, so a correction made on the Stock page sticks.

/** Most ingredients translated in one AI request. */
const BATCH_SIZE = 40

/**
 * Keep only well-formed entries: supported locales with a non-empty name of
 * at most 200 characters (mirrors the `valid_name_translations` DB check).
 */
export function cleanTranslations(value: unknown): NameTranslations {
  const out: NameTranslations = {}
  if (!value || typeof value !== 'object') return out
  for (const code of LOCALE_CODES) {
    const name = (value as Record<string, unknown>)[code]
    if (typeof name === 'string' && name.trim() && name.trim().length <= 200) out[code] = name.trim()
  }
  return out
}

function isComplete(translations: unknown): boolean {
  return Object.keys(cleanTranslations(translations)).length === LOCALE_CODES.length
}

/** Translate names into every app language, one result per name, in order. */
async function translateNames(names: string[]): Promise<NameTranslations[]> {
  const prompt = `You translate the names of groceries and household products for a shopping list and recipe app.
For every name in the input list, give the name a shopper would write on a shopping list in each language:
en (English), uk (Ukrainian), ru (Russian), pl (Polish).
Rules:
- Return one object per input name, in the same order as the input.
- Keep it as short as the input and keep its meaning, including details in parentheses.
- Brand, product and shop names stay as they are (e.g. "Kinder", "Żabka", "Corona"); translate only the rest.
- Start with a capital letter when the input does.
- For the language the input is already written in, return the input unchanged.

Input (JSON array): ${JSON.stringify(names)}`

  const property = { type: 'STRING' }
  const result = await generateJson(prompt, {
    type: 'ARRAY',
    items: {
      type: 'OBJECT',
      properties: Object.fromEntries(LOCALE_CODES.map((code) => [code, property])),
      required: [...LOCALE_CODES],
    },
  })
  if (!Array.isArray(result) || result.length !== names.length) {
    throw new Error(`expected ${names.length} translations, got ${Array.isArray(result) ? result.length : typeof result}`)
  }
  return result.map(cleanTranslations)
}

/**
 * Fill in missing languages for up to `BATCH_SIZE` of a house's ingredients.
 * Returns how many ingredients got translations; 0 when nothing was missing
 * or no AI key is configured. Needs a house owner's client (RLS).
 */
export async function fillMissingTranslations(client: SupabaseClient, houseId: string): Promise<number> {
  if (!geminiConfigured()) return 0

  const { data, error } = await client
    .from('ingredients')
    .select('id, name, translations')
    .eq('house_id', houseId)
    .order('created_at', { ascending: false })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  // Newest first: a just-created ingredient is the one someone is looking at.
  const todo = (data ?? []).filter((row) => !isComplete(row.translations)).slice(0, BATCH_SIZE)
  if (todo.length === 0) return 0

  const translated = await translateNames(todo.map((row) => row.name))
  const fill: Record<string, NameTranslations> = {}
  todo.forEach((row, i) => {
    const names = translated[i]
    if (names && Object.keys(names).length > 0) fill[row.id] = names
  })
  if (Object.keys(fill).length === 0) return 0

  const { error: fillErr } = await client.rpc('fill_ingredient_translations', {
    p_house_id: houseId,
    p_translations: fill,
  })
  if (fillErr) throw createError({ statusCode: 500, statusMessage: fillErr.message })
  return Object.keys(fill).length
}

/**
 * Translate a house's untranslated ingredients after the response is sent, for
 * requests that may have created ingredients. A failure only leaves names
 * untranslated for now (the Stock page retries), so it is logged, not thrown.
 */
export function translateInBackground(event: H3Event, client: SupabaseClient, houseId: string): void {
  const task = fillMissingTranslations(client, houseId).catch((err) => {
    console.warn('[translations] could not translate ingredient names:', err?.message ?? err)
  })
  // Keeps the work alive on serverless runtimes; on Node it runs regardless.
  ;(event as H3Event & { waitUntil?: (p: Promise<unknown>) => void }).waitUntil?.(task)
}
