import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'

export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('stock_items')
    .select('id, name, quantity, unit, updated_at')
    .eq('house_id', house.id)
    .order('name', { ascending: true })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data ?? []
})
