import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { shoppingItemPatchSchema } from '../../utils/schemas'
import { convertQuantity } from '../../utils/units'

/**
 * Update a shopping list item.
 *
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
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')
  // Body is validated/sanitized via zod before use (see schemas.ts).
  const body = shoppingItemPatchSchema.parse(await readBody(event))

  // Load the current item (scoped to the active house) so we can compute the
  // stock delta and keep the check/uncheck transition idempotent.
  const { data: current, error: loadErr } = await client
    .from('shopping_list_items')
    .select('id, ingredient_id, quantity, unit, checked, stock_applied')
    .eq('id', id)
    .eq('house_id', house.id)
    .single()
  if (loadErr) throw createError({ statusCode: 404, statusMessage: loadErr.message })

  const patch: Record<string, unknown> = {}
  if (body.quantity !== undefined) patch.quantity = body.quantity

  if (typeof body.checked === 'boolean' && body.checked !== current.checked) {
    patch.checked = body.checked
    await syncStock(client, house.id, current, body.checked, patch)
  }

  const { data, error } = await client
    .from('shopping_list_items')
    .update(patch)
    .eq('id', id)
    .eq('house_id', house.id)
    .select('id, quantity, unit, checked, source, ingredients(name)')
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return {
    id: data.id,
    name: (data as any).ingredients?.name ?? '',
    quantity: data.quantity,
    unit: data.unit,
    checked: data.checked,
    source: (data as any).source,
  }
})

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
  patch: Record<string, unknown>,
) {
  if (checked) {
    // Nothing to add for unquantified items, or if we've already applied.
    const qty = typeof item.quantity === 'number' ? item.quantity : null
    if (qty === null || qty <= 0 || item.stock_applied !== null) return

    const ingredient = await loadIngredientStock(client, houseId, item.ingredient_id)
    if (!ingredient) return

    // Default the stock unit to the item's unit when the ingredient has none
    // yet (mirrors the cook / receipt stock behavior).
    const nextUnit = ingredient.stock_unit ?? item.unit ?? null
    const added = convertQuantity(qty, item.unit, nextUnit)
    // Incompatible units: still mark bought, but leave stock untouched.
    if (added === null) return

    const nextQty = Number(ingredient.stock_quantity ?? 0) + added
    const { error } = await client
      .from('ingredients')
      .update({ stock_quantity: nextQty, stock_unit: nextUnit })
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
      const removed = convertQuantity(item.stock_applied, item.unit, ingredient.stock_unit)
      if (removed !== null) {
        const nextQty = Math.max(0, Number(ingredient.stock_quantity ?? 0) - removed)
        const { error } = await client
          .from('ingredients')
          .update({ stock_quantity: nextQty })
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
): Promise<{ stock_quantity: number | null; stock_unit: string | null } | null> {
  const { data, error } = await client
    .from('ingredients')
    .select('stock_quantity, stock_unit')
    .eq('id', ingredientId)
    .eq('house_id', houseId)
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data ?? null
}
