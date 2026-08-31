import { getClient, requireUser } from '../../utils/db'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('stock_items')
    .select('id, name, quantity, unit, updated_at')
    .order('name', { ascending: true })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data ?? []
})
