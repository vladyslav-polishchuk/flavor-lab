import { convertQuantity } from './units'

/** A recipe line reduced to what's needed for stock/cook checks. */
export interface RecipeLineLike {
  ingredientId: string | null
  quantity: number | null
  unit: string | null
}

/** Pantry stock for a single ingredient. */
export interface StockEntry {
  quantity: number
  unit: string | null
}

/** Build a lookup of pantry stock keyed by canonical ingredient id. */
export function stockIndex(
  rows: Array<{ id: string; stock_quantity: number | null; stock_unit: string | null }>,
): Map<string, StockEntry> {
  const map = new Map<string, StockEntry>()
  for (const row of rows) {
    if (!row?.id) continue
    map.set(row.id, {
      quantity: Number(row.stock_quantity ?? 0),
      unit: row.stock_unit ?? null,
    })
  }
  return map
}

/**
 * Whether a recipe can be cooked right now from current stock. Lines with no
 * quantity are treated as available (nothing measurable to consume). A recipe
 * is cookable only when every measurable line has a matching stock entry whose
 * amount (converted into the stock unit) covers what the recipe needs. Lines
 * with incompatible units or no stock entry make the recipe not cookable.
 */
export function canCookRecipe(
  lines: RecipeLineLike[],
  stock: Map<string, StockEntry>,
): boolean {
  for (const line of lines) {
    if (line.quantity === null || line.quantity === undefined || line.quantity <= 0) continue
    if (!line.ingredientId) return false

    const entry = stock.get(line.ingredientId)
    if (!entry) return false

    const needed = convertQuantity(line.quantity, line.unit, entry.unit)
    if (needed === null) return false
    if (entry.quantity < needed) return false
  }
  return true
}

/** Start of the current month in UTC. */
export function startOfMonthUtc(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}

/**
 * Count how many times a recipe was cooked in total and this (UTC) month from a
 * flat list of cook-log rows.
 */
export function cookCounts(
  logs: Array<{ recipe_id: string; cooked_at: string }>,
  recipeId: string,
  now: Date = new Date(),
): { total: number; thisMonth: number } {
  const monthStart = startOfMonthUtc(now).getTime()
  let total = 0
  let thisMonth = 0
  for (const log of logs) {
    if (log.recipe_id !== recipeId) continue
    total += 1
    if (new Date(log.cooked_at).getTime() >= monthStart) thisMonth += 1
  }
  return { total, thisMonth }
}
