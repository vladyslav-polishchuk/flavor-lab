import { convertQuantity } from './units'

// How much to actually buy, as opposed to how much a recipe uses.
//
// Recipes ask for amounts nobody can buy (4 g of salt, 15 ml of olive oil);
// shops sell packs (a 1 kg bag, a 500 ml bottle). An ingredient's pack size
// (`pack_quantity` + `pack_unit`, null = sold loose in any amount) turns a
// shortfall into whole packs, and stock that already covers the need keeps the
// product off the "to buy" part of the list altogether.

/** An amount in a known unit (`pieces` for a plain count). */
export interface Amount {
  quantity: number
  unit: string
}

/**
 * Stock counts as running low when, after cooking, less than this share of a
 * pack would be left (or, for loose products, less than one more round of the
 * same need).
 */
export const LOW_STOCK_PACK_SHARE = 0.25

/**
 * A quantity without a unit is a plain count ("2 eggs"), so treat it as
 * `pieces`; otherwise "Eggs 2" and "Eggs 3 pieces" could never be merged.
 */
export function countUnit(unit: string | null | undefined): string {
  return unit?.trim() || 'pieces'
}

/** Trim floating-point noise from unit conversions (e.g. 0.1 + 0.2). */
export function round(value: number): number {
  return Math.round(value * 1000) / 1000
}

export function packOf(
  row: { pack_quantity?: unknown; pack_unit?: string | null } | null | undefined,
): Amount | null {
  const quantity = Number(row?.pack_quantity)
  if (!row || row.pack_quantity === null || row.pack_quantity === undefined || !(quantity > 0))
    return null
  return { quantity, unit: countUnit(row.pack_unit) }
}

export function stockOf(
  row: { stock_quantity?: unknown; stock_unit?: string | null } | null | undefined,
): Amount | null {
  const quantity = Number(row?.stock_quantity ?? 0)
  if (!row || !(quantity > 0)) return null
  return { quantity, unit: countUnit(row.stock_unit) }
}

export function stockIn(stock: Amount | null, unit: string): number {
  if (!stock) return 0
  return convertQuantity(stock.quantity, stock.unit, unit) ?? 0
}

/**
 * Round an amount up to whole packs, expressed in the pack's unit (15 ml with a
 * 500 ml bottle → 500 ml; 1200 g with 1 kg bags → 2 kg).
 * Loose products, and packs in a unit the amount can't be converted to, keep
 * the exact amount.
 */
export function roundUpToPacks(amount: Amount, pack: Amount | null): Amount {
  const inPackUnit = pack ? convertQuantity(amount.quantity, amount.unit, pack.unit) : null
  if (!pack || inPackUnit === null) return { quantity: round(amount.quantity), unit: amount.unit }
  // The epsilon keeps an exact multiple (1000 g for a 1 kg bag) at one pack
  // despite conversion noise.
  const packs = Math.max(1, Math.ceil(inPackUnit / pack.quantity - 1e-9))
  return { quantity: round(packs * pack.quantity), unit: pack.unit }
}

export type PurchasePlan = { covered: true } | ({ covered: false } & Amount)

/**
 * What to put on the list for a need, given what's in stock and how the
 * product is sold: nothing to buy when stock covers it, otherwise the
 * shortfall rounded up to whole packs. Stock in a unit that can't be compared
 * with the need counts as none.
 */
export function planPurchase(
  need: Amount,
  stock: Amount | null,
  pack: Amount | null,
): PurchasePlan {
  const shortfall = round(need.quantity - stockIn(stock, need.unit))
  if (shortfall <= 0) return { covered: true }
  return { covered: false, ...roundUpToPacks({ quantity: shortfall, unit: need.unit }, pack) }
}

/**
 * For a need that stock covers: would what's left afterwards be uncomfortably
 * little? True too when stock has since dropped below the need.
 */
export function isRunningLow(need: Amount, stock: Amount | null, pack: Amount | null): boolean {
  const leftover = stockIn(stock, need.unit) - need.quantity
  const packInNeedUnit = pack ? convertQuantity(pack.quantity, pack.unit, need.unit) : null
  const threshold = packInNeedUnit !== null ? packInNeedUnit * LOW_STOCK_PACK_SHARE : need.quantity
  return round(leftover) < round(threshold)
}

/**
 * What to buy for an "already at home" item the user wants anyway ("running
 * low, get another bottle"): the shortfall against current stock in whole
 * packs; when stock still covers the need, one pack (or, for a loose product,
 * the need itself). Unmeasured when there is neither a need nor a pack.
 */
export function buyAnyway(
  need: Amount | null,
  stock: Amount | null,
  pack: Amount | null,
): { quantity: number | null; unit: string | null } {
  const plan = need ? planPurchase(need, stock, pack) : null
  if (plan && !plan.covered) return { quantity: plan.quantity, unit: plan.unit }
  if (pack) return pack
  if (need) return roundUpToPacks(need, null)
  return { quantity: null, unit: null }
}
