import { convertQuantity } from './units'

// How pantry stock changes when food comes in (a shopping-list item is
// checked off as bought) or goes out (a recipe is cooked, or a bought item is
// unchecked again). Stock keeps its own unit; amounts are converted to it.

/** An ingredient's stock: `quantity` of `unit` (null unit = a plain count). */
export interface StockLevel {
  quantity: number
  unit: string | null
}

/**
 * Stock after putting `amount` away, in the stock's unit (or the amount's own
 * when the stock has none yet). Null when the units can't be compared (e.g.
 * pieces bought, grams in stock): the stock is then left as it is.
 */
export function addToStock(stock: StockLevel, amount: StockLevel): StockLevel | null {
  const unit = stock.unit ?? amount.unit
  const added = convertQuantity(amount.quantity, amount.unit, unit)
  if (added === null) return null
  return { quantity: stock.quantity + added, unit }
}

/**
 * Stock after using up `amount`, never below zero (a recipe may use more than
 * the pantry thought it had). Null when the units can't be compared.
 */
export function takeFromStock(stock: StockLevel, amount: StockLevel): StockLevel | null {
  const taken = convertQuantity(amount.quantity, amount.unit, stock.unit)
  if (taken === null) return null
  return { quantity: Math.max(0, stock.quantity - taken), unit: stock.unit }
}
