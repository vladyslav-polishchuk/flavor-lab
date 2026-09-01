// Canonical measurement units. Keep in sync with the client-side list in
// `app/composables/useUnits.ts`.
//
// Conversion uses a single merged scale for everything except `pieces`: grams
// and millilitres are treated as 1:1 (as implied by the spoon definitions),
// so any two `measure` units are inter-convertible via their factor. `pieces`
// lives in its own `count` dimension and only converts to itself.

export const UNIT_CODES = ['g', 'kg', 'ml', 'l', 'pieces', 'tsp', 'tbsp'] as const

export type UnitCode = (typeof UNIT_CODES)[number]

type Dimension = 'measure' | 'count'

interface UnitMeta {
  dim: Dimension
  factor: number
}

const UNIT_META: Record<UnitCode, UnitMeta> = {
  g: { dim: 'measure', factor: 1 },
  ml: { dim: 'measure', factor: 1 },
  kg: { dim: 'measure', factor: 1000 },
  l: { dim: 'measure', factor: 1000 },
  tsp: { dim: 'measure', factor: 5 },
  tbsp: { dim: 'measure', factor: 15 },
  pieces: { dim: 'count', factor: 1 },
}

function metaFor(unit: string | null | undefined): UnitMeta | null {
  if (!unit) return null
  const key = unit.trim() as UnitCode
  return UNIT_META[key] ?? null
}

// Best-effort mapping of common unit spellings (multilingual) onto the canonical
// codes. Used to normalize free-form units coming from the AI receipt parser.
const UNIT_SYNONYMS: Record<string, UnitCode> = {
  g: 'g', gram: 'g', grams: 'g', gr: 'g', 'г': 'g', 'гр': 'g',
  kg: 'kg', kilogram: 'kg', kilograms: 'kg', 'кг': 'kg',
  ml: 'ml', milliliter: 'ml', millilitre: 'ml', 'мл': 'ml',
  l: 'l', liter: 'l', litre: 'l', liters: 'l', litres: 'l', 'л': 'l',
  pieces: 'pieces', piece: 'pieces', pcs: 'pieces', pc: 'pieces', pack: 'pieces',
  bottle: 'pieces', can: 'pieces', unit: 'pieces', 'шт': 'pieces', 'штука': 'pieces',
  'szt': 'pieces',
  tsp: 'tsp', teaspoon: 'tsp', 'ч.л.': 'tsp', 'ч. л.': 'tsp',
  tbsp: 'tbsp', tablespoon: 'tbsp', 'ст.л.': 'tbsp', 'ст. л.': 'tbsp',
}

/** Normalize a free-form unit string to a canonical code, or `null` if unknown. */
export function normalizeUnit(raw: string | null | undefined): UnitCode | null {
  if (!raw) return null
  const key = raw.trim().toLowerCase()
  if ((UNIT_CODES as readonly string[]).includes(key)) return key as UnitCode
  return UNIT_SYNONYMS[key] ?? null
}

/**
 * Convert a quantity from one unit to another on the merged scale. Returns
 * `null` when the quantity is missing/NaN, either unit is unknown, or the units
 * live in different dimensions (e.g. `pieces` vs `g`) and so can't be compared.
 *
 * When both units are absent the quantity is returned unchanged (unitless).
 */
export function convertQuantity(
  qty: number | null | undefined,
  fromUnit: string | null | undefined,
  toUnit: string | null | undefined,
): number | null {
  if (qty === null || qty === undefined || Number.isNaN(qty)) return null

  const fromMeta = metaFor(fromUnit)
  const toMeta = metaFor(toUnit)

  // Both unitless: nothing to convert.
  if (!fromMeta && !toMeta) return qty
  // One side has a unit and the other doesn't, or dimensions differ: can't compare.
  if (!fromMeta || !toMeta) return null
  if (fromMeta.dim !== toMeta.dim) return null
  if (toMeta.factor === 0) return null

  return (qty * fromMeta.factor) / toMeta.factor
}

/**
 * Cost of a recipe line given a catalog price expressed per `priceQty priceUnit`.
 * Returns `null` when the amounts are missing or the two units are not in the
 * same dimension (e.g. `pieces` vs `g`).
 *
 * cost = price * (recipeQty * f(recipeUnit)) / (priceQty * f(priceUnit))
 */
export function convertibleCost(
  recipeQty: number | null | undefined,
  recipeUnit: string | null | undefined,
  price: number,
  priceQty: number,
  priceUnit: string | null | undefined,
): number | null {
  if (recipeQty === null || recipeQty === undefined || Number.isNaN(recipeQty)) return null

  const recipeMeta = metaFor(recipeUnit)
  const priceMeta = metaFor(priceUnit)

  // When either side has no unit, fall back to a plain per-quantity price only
  // if both sides are unitless; otherwise we can't safely convert.
  if (!recipeMeta && !priceMeta) {
    const refQty = priceQty > 0 ? priceQty : 1
    return price * (recipeQty / refQty)
  }
  if (!recipeMeta || !priceMeta) return null
  if (recipeMeta.dim !== priceMeta.dim) return null

  const recipeBase = recipeQty * recipeMeta.factor
  const priceBase = (priceQty > 0 ? priceQty : 1) * priceMeta.factor
  if (priceBase === 0) return null

  return price * (recipeBase / priceBase)
}
