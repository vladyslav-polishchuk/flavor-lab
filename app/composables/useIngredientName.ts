import type { LocaleCode, NameTranslations } from '#shared/utils/locales'

/** Anything carrying an ingredient's names, as the API returns them. */
export interface NamedIngredient {
  /** The name as first typed. */
  name: string
  translations?: NameTranslations | null
}

/**
 * Ingredient names in the current language. The API returns every name of an
 * ingredient and the language is picked here, so switching it needs no refetch.
 */
export function useIngredientName() {
  const { locale } = useI18n()

  /** The name to show: the current language's, else the name as typed. */
  function ingredientName(ing: NamedIngredient | null | undefined): string {
    if (!ing) return ''
    return ing.translations?.[locale.value as LocaleCode] || ing.name
  }

  /** Every name an ingredient goes by, in any language. */
  function allNames(ing: NamedIngredient): string[] {
    return [ing.name, ...Object.values(ing.translations ?? {})].filter((n): n is string => !!n)
  }

  /**
   * The ingredient a typed name refers to, in any language, case ignored. The
   * name shown in the current language wins, then the name as typed, so a word
   * two ingredients share across languages picks the one the user sees.
   */
  function findByName<T extends NamedIngredient>(list: readonly T[], text: string): T | undefined {
    const key = text.trim().toLowerCase()
    if (!key) return undefined
    const is = (name: string) => name.trim().toLowerCase() === key
    return (
      list.find((i) => is(ingredientName(i))) ??
      list.find((i) => is(i.name)) ??
      list.find((i) => allNames(i).some(is))
    )
  }

  /** Whether any of the ingredient's names contains `query` (for search boxes). */
  function nameIncludes(ing: NamedIngredient, query: string): boolean {
    const q = query.trim().toLowerCase()
    return !q || allNames(ing).some((n) => n.toLowerCase().includes(q))
  }

  /** Sort comparator by the shown name, in the current language's order. */
  function byIngredientName(a: NamedIngredient, b: NamedIngredient): number {
    return ingredientName(a).localeCompare(ingredientName(b), locale.value, {
      sensitivity: 'base',
      numeric: true,
    })
  }

  return { ingredientName, findByName, nameIncludes, byIngredientName }
}
