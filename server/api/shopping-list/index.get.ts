import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'
import { convertibleCost } from '../../utils/units'
import { categoryRank } from '../../utils/ingredients'
import { cleanTranslations } from '../../utils/translations'
import { countUnit, isRunningLow, packOf, stockOf, type Amount } from '../../utils/purchase'

export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('shopping_list_items')
    .select(
      'id, ingredient_id, quantity, unit, checked, source, recipe_ids, snack_weeks, covered, need_quantity, need_unit, created_at, ' +
        'ingredients(name, translations, category, price, price_quantity, price_unit, stock_quantity, stock_unit, pack_quantity, pack_unit)',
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

  // Flatten to the name-based shape the client expects, sorted the way the
  // shop is walked: by category (uncategorized last), then by name.
  return (data ?? [])
    .map((item: any) => ({
      id: item.id,
      ingredientId: item.ingredient_id,
      name: item.ingredients?.name ?? '',
      translations: cleanTranslations(item.ingredients?.translations),
      category: (item.ingredients?.category ?? null) as string | null,
      quantity: item.quantity === null ? null : Number(item.quantity),
      unit: item.unit,
      checked: item.checked,
      source: item.source,
      ...coverage(item),
      recipes: ((item.recipe_ids ?? []) as string[])
        .filter((id) => titles.has(id))
        .map((id) => ({ id, title: titles.get(id)! })),
      // Mondays of the meal-plan weeks whose snacks & treats this buys for.
      snackWeeks: (item.snack_weeks ?? []) as string[],
      unitPrice: unitPrice(item.unit, item.ingredients),
      created_at: item.created_at,
    }))
    .sort(
      (a, b) =>
        Number(a.checked) - Number(b.checked) ||
        categoryRank(a.category) - categoryRank(b.category) ||
        a.name.localeCompare(b.name),
    )
})

/**
 * What the item is for and how that compares with the pantry right now:
 *  - `need`: what the recipes use (null for "to taste" and manual items)
 *  - `have`: current stock, in the pantry's own unit (2 tsp of salt reads
 *    better against "0.5 kg" than against "100 tsp")
 *  - `pack`: how the product is sold (null = loose), for "1 × 500 ml"
 *  - `covered`: stock covered the need when the list was made ("already at
 *    home"); `runningLow` flags a covered item whose stock would end up below
 *    a quarter pack, or has since dropped below the need, so it is worth
 *    buying anyway
 */
function coverage(item: any): {
  covered: boolean
  runningLow: boolean
  need: Amount | null
  have: Amount | null
  pack: Amount | null
} {
  const ing = item.ingredients
  const stock = stockOf(ing)
  const pack = packOf(ing)
  const need: Amount | null =
    item.need_quantity === null || item.need_quantity === undefined
      ? null
      : { quantity: Number(item.need_quantity), unit: countUnit(item.need_unit) }
  const covered = !!item.covered && !item.checked
  const runningLow = covered && (need ? isRunningLow(need, stock, pack) : stock === null)
  return { covered, runningLow, need, have: stock, pack }
}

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
