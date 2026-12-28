// Keep in sync with UNIT_CODES in `server/utils/units.ts`.
export const UNIT_CODES = ['g', 'kg', 'ml', 'l', 'pieces', 'tsp', 'tbsp'] as const

export type UnitCode = (typeof UNIT_CODES)[number]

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
