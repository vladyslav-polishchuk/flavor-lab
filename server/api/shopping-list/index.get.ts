import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'
import { convertibleCost } from '../../utils/units'

export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('shopping_list_items')
    .select(
      'id, quantity, unit, checked, source, recipe_ids, created_at, ingredients(name, price, price_quantity, price_unit)',
    )
    .eq('house_id', house.id)
    .order('checked', { ascending: true })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  // Titles of the recipes the items are needed for. A recipe deleted since the
  // list was generated simply drops out.
  const recipeIds = [...new Set((data ?? []).flatMap((item: any) => item.recipe_ids ?? []))]
  const titles = new Map<string, string>()
  if (recipeIds.length > 0) {
    const { data: recipes, error: recipeErr } = await client
      .from('recipes')
      .select('id, title')
      .eq('house_id', house.id)
      .in('id', recipeIds)
    if (recipeErr) throw createError({ statusCode: 500, statusMessage: recipeErr.message })
    for (const r of recipes ?? []) titles.set(r.id, r.title)
  }

  // Flatten to the name-based shape the client expects, sorted by name.
  return (data ?? [])
    .map((item: any) => ({
      id: item.id,
      name: item.ingredients?.name ?? '',
      quantity: item.quantity,
      unit: item.unit,
      checked: item.checked,
      source: item.source,
      recipes: ((item.recipe_ids ?? []) as string[])
        .filter((id) => titles.has(id))
        .map((id) => ({ id, title: titles.get(id)! })),
      unitPrice: unitPrice(item.unit, item.ingredients),
      created_at: item.created_at,
    }))
    .sort((a, b) => Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name))
})

/**
 * Price of one `unit` of the item from the ingredient's catalog price, so the
 * client can show `quantity × unitPrice` and keep it live while the quantity is
 * edited. `null` when the ingredient has no price or its price unit can't be
 * converted to the item's unit (e.g. priced per kg, listed in pieces).
 *
 * A missing unit is a plain count on both sides, so "2" matches "per 1 piece".
 */
function unitPrice(
  unit: string | null,
  ing: { price: number | null; price_quantity: number | null; price_unit: string | null } | null,
): number | null {
  if (!ing || ing.price === null || ing.price === undefined) return null
  return convertibleCost(
    1,
    unit?.trim() || 'pieces',
    Number(ing.price),
    Number(ing.price_quantity ?? 1),
    ing.price_unit?.trim() || 'pieces',
  )
}
