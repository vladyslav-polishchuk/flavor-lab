// Canonical measurement units. Keep in sync with the server-side list in
// `server/utils/units.ts` (UNIT_CODES).
export const UNIT_CODES = ['g', 'kg', 'ml', 'l', 'pieces', 'tsp', 'tbsp'] as const

export type UnitCode = (typeof UNIT_CODES)[number]

/**
 * Translatable unit helpers. Labels are resolved through i18n (`units.<code>`),
 * so selects and read-only displays stay localized.
 */
export function useUnits() {
  const { t } = useI18n()

  function unitLabel(code: string | null | undefined): string {
    if (!code) return ''
    return UNIT_CODES.includes(code as UnitCode) ? t(`units.${code}`) : code
  }

  const unitOptions = computed(() =>
    UNIT_CODES.map((code) => ({ code, label: t(`units.${code}`) })),
  )

  return { UNIT_CODES, unitLabel, unitOptions }
}
