import { LOCALE_CODES, type NameTranslations } from '#shared/utils/locales'

// Ingredient names are free text typed in any of the app's languages; each
// ingredient can keep its name per language in `ingredients.translations`
// (see the migration), edited on the Stock page. A missing language shows the
// name as typed.

/**
 * Keep only well-formed entries: supported locales with a non-empty name of
 * at most 200 characters (mirrors the `valid_name_translations` DB check).
 */
export function cleanTranslations(value: unknown): NameTranslations {
  const out: NameTranslations = {}
  if (!value || typeof value !== 'object') return out
  for (const code of LOCALE_CODES) {
    const name = (value as Record<string, unknown>)[code]
    if (typeof name === 'string' && name.trim() && name.trim().length <= 200)
      out[code] = name.trim()
  }
  return out
}
