import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { generateListSchema } from '../../utils/schemas'

/**
 * Build a shopping list from the selected recipes:
 *  1. gather all ingredients of the chosen recipes
 *  2. sum quantities per (name, unit)
 *  3. subtract whatever is already in the pantry
 *  4. keep only what is still needed
 * The generated list replaces the current one.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const { recipeIds } = generateListSchema.parse(await readBody(event))

  const { data: ingredients, error: ingErr } = await client
    .from('ingredients')
    .select('name, quantity, unit, recipe_id')
    .in('recipe_id', recipeIds)
  if (ingErr) throw createError({ statusCode: 500, statusMessage: ingErr.message })

  const { data: stock, error: stockErr } = await client
    .from('stock_items')
    .select('name, quantity, unit')
    .eq('house_id', house.id)
  if (stockErr) throw createError({ statusCode: 500, statusMessage: stockErr.message })

  const key = (name: string, unit: string | null | undefined) =>
    `${name.trim().toLowerCase()}|${(unit ?? '').trim().toLowerCase()}`

  // Aggregate needed quantities.
  const needed = new Map<string, { name: string; unit: string | null; quantity: number | null }>()
  for (const ing of ingredients ?? []) {
    const k = key(ing.name, ing.unit)
    const current = needed.get(k)
    const qty = typeof ing.quantity === 'number' ? ing.quantity : null
    if (!current) {
      needed.set(k, { name: ing.name.trim(), unit: ing.unit ?? null, quantity: qty })
    } else if (current.quantity !== null && qty !== null) {
      current.quantity += qty
    } else {
      // If any part is unquantified, treat the whole line as "just buy it".
      current.quantity = null
    }
  }

  // Subtract pantry stock.
  const stockMap = new Map<string, number>()
  for (const s of stock ?? []) {
    stockMap.set(key(s.name, s.unit), Number(s.quantity ?? 0))
  }

  const rows: Array<{ house_id: string; name: string; quantity: number | null; unit: string | null }> = []
  for (const [k, item] of needed) {
    const have = stockMap.get(k) ?? 0
    if (item.quantity === null) {
      // Unknown amount needed: only add if we have none in stock.
      if (have <= 0) rows.push({ house_id: house.id, name: item.name, quantity: null, unit: item.unit })
    } else {
      const remaining = item.quantity - have
      if (remaining > 0) {
        rows.push({ house_id: house.id, name: item.name, quantity: remaining, unit: item.unit })
      }
    }
  }

  // Replace the existing list.
  const { error: clearErr } = await client
    .from('shopping_list_items')
    .delete()
    .eq('house_id', house.id)
  if (clearErr) throw createError({ statusCode: 500, statusMessage: clearErr.message })

  if (rows.length > 0) {
    const { error: insErr } = await client.from('shopping_list_items').insert(rows)
    if (insErr) throw createError({ statusCode: 500, statusMessage: insErr.message })
  }

  return { count: rows.length }
})
