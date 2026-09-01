import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { generateListSchema } from '../../utils/schemas'

/**
 * Build a shopping list from the selected recipes:
 *  1. gather all ingredients of the chosen recipes
 *  2. sum quantities per (ingredient, unit)
 *  3. subtract whatever is already in the pantry
 *  4. keep only what is still needed
 * The generated list replaces the current one.
 *
 * Matching is now by canonical `ingredient_id` (plus unit, since amounts across
 * different units cannot be summed), instead of the old free-text name key.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const { recipeIds } = generateListSchema.parse(await readBody(event))

  const { data: ingredients, error: ingErr } = await client
    .from('recipe_ingredients')
    .select('ingredient_id, quantity, unit, recipe_id')
    .in('recipe_id', recipeIds)
  if (ingErr) throw createError({ statusCode: 500, statusMessage: ingErr.message })

  // Pantry stock now lives on the ingredient rows.
  const { data: stock, error: stockErr } = await client
    .from('ingredients')
    .select('id, stock_quantity, stock_unit')
    .eq('house_id', house.id)
  if (stockErr) throw createError({ statusCode: 500, statusMessage: stockErr.message })

  const key = (ingredientId: string, unit: string | null | undefined) =>
    `${ingredientId}|${(unit ?? '').trim().toLowerCase()}`

  // Aggregate needed quantities.
  const needed = new Map<
    string,
    { ingredientId: string; unit: string | null; quantity: number | null }
  >()
  for (const ing of ingredients ?? []) {
    const k = key(ing.ingredient_id, ing.unit)
    const current = needed.get(k)
    const qty = typeof ing.quantity === 'number' ? ing.quantity : null
    if (!current) {
      needed.set(k, { ingredientId: ing.ingredient_id, unit: ing.unit ?? null, quantity: qty })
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
    stockMap.set(key(s.id, s.stock_unit), Number(s.stock_quantity ?? 0))
  }

  const rows: Array<{
    house_id: string
    ingredient_id: string
    quantity: number | null
    unit: string | null
    source: string
  }> = []
  for (const [k, item] of needed) {
    const have = stockMap.get(k) ?? 0
    if (item.quantity === null) {
      // Unknown amount needed: only add if we have none in stock.
      if (have <= 0)
        rows.push({ house_id: house.id, ingredient_id: item.ingredientId, quantity: null, unit: item.unit, source: 'recipe' })
    } else {
      const remaining = item.quantity - have
      if (remaining > 0) {
        rows.push({ house_id: house.id, ingredient_id: item.ingredientId, quantity: remaining, unit: item.unit, source: 'recipe' })
      }
    }
  }

  // Replace only the recipe-generated items; manually-added items (and their
  // checked/stock state) are preserved across regeneration.
  const { error: clearErr } = await client
    .from('shopping_list_items')
    .delete()
    .eq('house_id', house.id)
    .eq('source', 'recipe')
  if (clearErr) throw createError({ statusCode: 500, statusMessage: clearErr.message })

  if (rows.length > 0) {
    const { error: insErr } = await client.from('shopping_list_items').insert(rows)
    if (insErr) throw createError({ statusCode: 500, statusMessage: insErr.message })
  }

  return { count: rows.length }
})
