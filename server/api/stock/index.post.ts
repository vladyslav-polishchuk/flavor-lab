import { getClient, requireUser } from '../../utils/db'
import { stockInputSchema } from '../../utils/schemas'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const client = await getClient(event)
  const body = stockInputSchema.parse(await readBody(event))

  // Upsert on (user_id, name) so adding an existing item updates it in place.
  const { data, error } = await client
    .from('stock_items')
    .upsert(
      {
        user_id: user.id,
        name: body.name,
        quantity: body.quantity,
        unit: body.unit ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,name' },
    )
    .select('id, name, quantity, unit, updated_at')
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data
})
