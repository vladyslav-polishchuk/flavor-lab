import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { stockInputSchema } from '../../utils/schemas'

export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const body = stockInputSchema.parse(await readBody(event))

  // Upsert on (house_id, name) so adding an existing item updates it in place.
  const { data, error } = await client
    .from('stock_items')
    .upsert(
      {
        house_id: house.id,
        name: body.name,
        quantity: body.quantity,
        unit: body.unit ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'house_id,name' },
    )
    .select('id, name, quantity, unit, updated_at')
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data
})
