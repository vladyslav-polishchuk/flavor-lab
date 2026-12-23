// Shared pantry types and shelf-life helpers (pure, no i18n; see
// `useShelfLife` for the translated labels).

/** One house ingredient as returned by `/api/ingredients`. */
export interface PantryIngredient {
  id: string
  name: string
  stockQuantity: number
  stockUnit: string | null
  price: number | null
  priceQuantity: number | null
  priceUnit: string | null
  /** Roughly how many days it stays fresh after buying; null = not set / keeps. */
  shelfLifeDays: number | null
  createdAt: string
}

/** Longest shelf life accepted (mirrors the DB check and the server schema). */
export const MAX_SHELF_LIFE_DAYS = 3650

/** Periods a shelf life can be entered in, with their length in days. */
export const SHELF_LIFE_PERIODS = { days: 1, weeks: 7, months: 30, years: 365 } as const
export type ShelfLifePeriod = keyof typeof SHELF_LIFE_PERIODS

/**
 * Express a day count in the largest period that divides it evenly, so a
 * stored 14 reads as "2 weeks" and 365 as "1 year" (and edits round-trip).
 */
export function splitShelfLife(days: number): { value: number; period: ShelfLifePeriod } {
  for (const period of ['years', 'months', 'weeks'] as const) {
    const size = SHELF_LIFE_PERIODS[period]
    if (days % size === 0) return { value: days / size, period }
  }
  return { value: days, period: 'days' }
}

/** Shelf-life buckets used by the Pantry filter. */
export type ShelfLifeBucket = 'short' | 'medium' | 'long' | 'unset'

export function shelfLifeBucket(days: number | null): ShelfLifeBucket {
  if (days === null) return 'unset'
  if (days <= 7) return 'short'
  if (days <= 30) return 'medium'
  return 'long'
}
