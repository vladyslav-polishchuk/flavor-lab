import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'

export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('shopping_list_items')
    .select('id, name, quantity, unit, checked, created_at')
    .eq('house_id', house.id)
    .order('checked', { ascending: true })
    .order('name', { ascending: true })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data ?? []
})
