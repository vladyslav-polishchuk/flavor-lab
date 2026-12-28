import type { TablesUpdate } from '#shared/types/database.types'
import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { shoppingItemPatchSchema } from '../../utils/schemas'
import { buyAnyway, countUnit, packOf, stockOf } from '../../utils/purchase'
import { addToStock, takeFromStock, type StockLevel } from '../../utils/stock'
import { cleanTranslations } from '../../utils/translations'
import { requireRouterParam } from '../../utils/params'

/**
 * Toggling `checked` syncs pantry stock:
 *  - checking (bought)  → add the item's current quantity to the linked
 *    ingredient's `stock_quantity` (converted to the stock unit) and remember
 *    the applied amount in `stock_applied`.
 *  - unchecking         → reverse the previously applied amount.
 *
 * The item's `quantity` is the source of truth for how much was bought, so a
 * "needed 1 egg but bought a 10-pack" case is handled by editing the quantity
 * to 10 before checking. Unquantified items (`quantity = null`) only toggle the
 * visual state and never touch stock.
 *
 * `buy: true` moves an "already at home" (covered) item to the items to buy:
 * the shortfall against current stock in whole packs, and at least one pack
 * ("running low, get another bottle"). With `outOfStock: true` the pantry
 * stock is set to zero first ("I'm out of it"), so the item gets the full need.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = requireRouterParam(event, 'id')
  const body = shoppingItemPatchSchema.parse(await readBody(event))

  const { data: current, error: loadErr } = await client
    .from('shopping_list_items')
    .select(
      'id, ingredient_id, quantity, unit, checked, stock_applied, covered, need_quantity, need_unit',
    )
    .eq('id', id)
    .eq('house_id', house.id)
    .single()
  if (loadErr) throw createError({ statusCode: 404, statusMessage: loadErr.message })

  const patch: TablesUpdate<'shopping_list_items'> = {}
  if (body.quantity !== undefined) patch.quantity = body.quantity

  if (body.buy && current.covered && !current.checked) {
    Object.assign(patch, await buyCovered(client, house.id, current, body.outOfStock === true))
  }

  if (typeof body.checked === 'boolean' && body.checked !== current.checked) {
    patch.checked = body.checked
    await syncStock(client, house.id, current, body.checked, patch)
  }

  const { data, error } = await client
    .from('shopping_list_items')
    .update(patch)
    .eq('id', id)
    .eq('house_id', house.id)
    .select('id, quantity, unit, checked, covered, source, ingredients(name, translations)')
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return {
    id: data.id,
    name: data.ingredients?.name ?? '',
    translations: cleanTranslations(data.ingredients?.translations),
    quantity: data.quantity,
    unit: data.unit,
    checked: data.checked,
    covered: data.covered,
    source: data.source,
  }
})

async function buyCovered(
  client: Awaited<ReturnType<typeof getClient>>,
  houseId: string,
  item: { ingredient_id: string; need_quantity: number | null; need_unit: string | null },
  outOfStock: boolean,
): Promise<TablesUpdate<'shopping_list_items'>> {
  const { data: ing, error } = await client
    .from('ingredients')
    .select('stock_quantity, stock_unit, pack_quantity, pack_unit')
    .eq('id', item.ingredient_id)
    .eq('house_id', houseId)
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  if (outOfStock) {
    const { error: stockErr } = await client
      .from('ingredients')
      .update({ stock_quantity: 0 })
      .eq('id', item.ingredient_id)
      .eq('house_id', houseId)
    if (stockErr) throw createError({ statusCode: 500, statusMessage: stockErr.message })
  }

  const need =
    item.need_quantity === null
      ? null
      : { quantity: Number(item.need_quantity), unit: countUnit(item.need_unit) }
  const amount = buyAnyway(need, outOfStock ? null : stockOf(ing), packOf(ing))
  return { covered: false, quantity: amount.quantity, unit: amount.unit }
}

type CurrentItem = {
  ingredient_id: string
  quantity: number | null
  unit: string | null
  stock_applied: number | null
}

/**
 * Apply (on check) or reverse (on uncheck) the pantry stock change for an item,
 * mutating `patch` with the new `stock_applied` value.
 */
async function syncStock(
  client: Awaited<ReturnType<typeof getClient>>,
  houseId: string,
  item: CurrentItem,
  checked: boolean,
  patch: TablesUpdate<'shopping_list_items'>,
) {
  if (checked) {
    const qty = typeof item.quantity === 'number' ? item.quantity : null
    if (qty === null || qty <= 0 || item.stock_applied !== null) return

    const ingredient = await loadIngredientStock(client, houseId, item.ingredient_id)
    if (!ingredient) return

    const next = addToStock(ingredient, { quantity: qty, unit: item.unit })
    // Incompatible units: still mark bought, but leave stock untouched.
    if (!next) return

    const { error } = await client
      .from('ingredients')
      .update({ stock_quantity: next.quantity, stock_unit: next.unit })
      .eq('id', item.ingredient_id)
      .eq('house_id', houseId)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })

    // Remember the applied amount in the item's own unit so unchecking can
    // reverse it exactly, even if the quantity is later edited.
    patch.stock_applied = qty
  } else {
    if (item.stock_applied === null) return

    const ingredient = await loadIngredientStock(client, houseId, item.ingredient_id)
    if (ingredient) {
      const next = takeFromStock(ingredient, { quantity: item.stock_applied, unit: item.unit })
      if (next) {
        const { error } = await client
          .from('ingredients')
          .update({ stock_quantity: next.quantity })
          .eq('id', item.ingredient_id)
          .eq('house_id', houseId)
        if (error) throw createError({ statusCode: 500, statusMessage: error.message })
      }
    }
    patch.stock_applied = null
  }
}

async function loadIngredientStock(
  client: Awaited<ReturnType<typeof getClient>>,
  houseId: string,
  ingredientId: string,
): Promise<StockLevel | null> {
  const { data, error } = await client
    .from('ingredients')
    .select('stock_quantity, stock_unit')
    .eq('id', ingredientId)
    .eq('house_id', houseId)
    .maybeSingle<{ stock_quantity: number | null; stock_unit: string | null }>()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data ? { quantity: Number(data.stock_quantity ?? 0), unit: data.stock_unit } : null
}
