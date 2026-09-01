import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { shoppingItemPatchSchema } from '../../utils/schemas'

export default defineEventHandler(async (event) => {
  await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')
  const body = shoppingItemPatchSchema.parse(await readBody(event))

  const patch: Record<string, unknown> = {}
  if (typeof body.checked === 'boolean') patch.checked = body.checked
  if (body.quantity !== undefined) patch.quantity = body.quantity

  const { data, error } = await client
    .from('shopping_list_items')
    .update(patch)
    .eq('id', id)
    .select('id, quantity, unit, checked, ingredients(name)')
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return {
    id: data.id,
    name: (data as any).ingredients?.name ?? '',
    quantity: data.quantity,
    unit: data.unit,
    checked: data.checked,
  }
})
