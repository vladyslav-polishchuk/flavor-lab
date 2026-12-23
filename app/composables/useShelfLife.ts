import { SHELF_LIFE_PERIODS, splitShelfLife, type ShelfLifePeriod } from '~/utils/pantry'

/**
 * Translated shelf-life labels. Durations use short forms ("2 wk", "2 тиж.")
 * so they read well in every locale without plural rules.
 */
export function useShelfLife() {
  const { t } = useI18n()

  /** "~2 wk" style label for a stored day count; '' when unset. */
  function formatShelfLife(days: number | null | undefined): string {
    if (!days) return ''
    const { value, period } = splitShelfLife(days)
    return t(`pantry.duration.${period}`, { count: value })
  }

  const periodOptions = computed(() =>
    (Object.keys(SHELF_LIFE_PERIODS) as ShelfLifePeriod[]).map((period) => ({
      value: period,
      label: t(`pantry.period.${period}`),
    })),
  )

  return { formatShelfLife, periodOptions }
}
