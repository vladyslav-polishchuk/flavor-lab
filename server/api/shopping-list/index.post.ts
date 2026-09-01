import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { resolveIngredient } from '../../utils/ingredients'
import { shoppingItemCreateSchema } from '../../utils/schemas'

/**
 * Manually add an item to the shopping list.
 *
 * The name is resolved to (or creates) a house-scoped ingredient row so that
 * checking the item off later can update pantry stock uniformly — whether it's
 * a cooking ingredient (milk) or a non-cooking staple (napkins).
 *
 * Manual items are tagged `source = 'manual'` so they survive list regeneration
 * (which only replaces `source = 'recipe'` rows).
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  // Input is validated/sanitized via zod before any use (see schemas.ts).
  const body = shoppingItemCreateSchema.parse(await readBody(event))

  const ingredientId = await resolveIngredient(client, house.id, body.name)

  const { data, error } = await client
    .from('shopping_list_items')
    .insert({
      house_id: house.id,
      ingredient_id: ingredientId,
      quantity: body.quantity ?? null,
      unit: body.unit ?? null,
      checked: false,
      source: 'manual',
    })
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
