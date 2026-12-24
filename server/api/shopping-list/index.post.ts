import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { resolveIngredientLines } from '../../utils/ingredients'
import { cleanTranslations, translateInBackground } from '../../utils/translations'
import { shoppingItemCreateSchema } from '../../utils/schemas'
import { packOf } from '../../utils/purchase'

/**
 * Manually add an item to the shopping list.
 *
 * The item is an existing ingredient (`ingredientId`, checked against the
 * house) or a new one created from `name`, so that checking the item off later
 * can update pantry stock uniformly — whether it's a cooking ingredient (milk)
 * or a non-cooking staple (napkins).
 *
 * Manual items are tagged `source = 'manual'` so they survive list regeneration
 * (which only replaces `source = 'recipe'` rows).
 *
 * Without a quantity, an ingredient sold in packs defaults to one pack ("olive
 * oil" → 1 × 500 ml), so it is priced and added to stock when checked.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  // Input is validated/sanitized via zod before any use (see schemas.ts).
  const body = shoppingItemCreateSchema.parse(await readBody(event))

  const ingredientId = (await resolveIngredientLines(client, house.id, [body]))[0]!

  let amount: { quantity: number | null; unit: string | null } = { quantity: body.quantity ?? null, unit: body.unit ?? null }
  if (amount.quantity === null) {
    const { data: ing, error: ingErr } = await client
      .from('ingredients')
      .select('pack_quantity, pack_unit')
      .eq('id', ingredientId)
      .eq('house_id', house.id)
      .maybeSingle()
    if (ingErr) throw createError({ statusCode: 500, statusMessage: ingErr.message })
    const pack = packOf(ing)
    if (pack) amount = pack
  }

  const { data, error } = await client
    .from('shopping_list_items')
    .insert({
      house_id: house.id,
      ingredient_id: ingredientId,
      quantity: amount.quantity,
      unit: amount.unit,
      checked: false,
      source: 'manual',
    })
    .select('id, quantity, unit, checked, source, ingredients(name, translations)')
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!body.ingredientId) translateInBackground(event, client, house.id)

  return {
    id: data.id,
    name: (data as any).ingredients?.name ?? '',
    translations: cleanTranslations((data as any).ingredients?.translations),
    quantity: data.quantity,
    unit: data.unit,
    checked: data.checked,
    source: (data as any).source,
  }
})
