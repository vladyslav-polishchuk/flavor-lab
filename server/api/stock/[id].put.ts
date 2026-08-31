import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { stockUpdateSchema } from '../../utils/schemas'

export default defineEventHandler(async (event) => {
  await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')
  const body = stockUpdateSchema.parse(await readBody(event))

  const { data, error } = await client
    .from('stock_items')
    .update({
      quantity: body.quantity,
      unit: body.unit ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id, name, quantity, unit, updated_at')
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data
})
