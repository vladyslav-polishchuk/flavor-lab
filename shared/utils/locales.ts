/**
 * The app's languages. `nuxt.config.ts`, request validation and ingredient
 * name translations all read this list, so adding a language starts here.
 * Keep the `valid_name_translations` DB check in sync.
 */
export const LOCALES = [
  { code: 'en', name: 'English', language: 'en-US' },
  { code: 'uk', name: 'Українська', language: 'uk-UA' },
  { code: 'ru', name: 'Русский', language: 'ru-RU' },
  { code: 'pl', name: 'Polski', language: 'pl-PL' },
] as const

export type LocaleCode = (typeof LOCALES)[number]['code']

export const LOCALE_CODES = LOCALES.map((l) => l.code) as [LocaleCode, ...LocaleCode[]]

/**
 * An ingredient's name per language, e.g. `{ en: 'Eggs', uk: 'Яйця' }`. A
 * language missing here shows the name as it was first typed.
 */
export type NameTranslations = Partial<Record<LocaleCode, string>>
