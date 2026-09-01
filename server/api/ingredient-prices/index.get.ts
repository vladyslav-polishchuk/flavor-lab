import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'

// List the ingredient price catalog for the active house.
export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('ingredient_prices')
    .select('id, name, price, quantity, unit, updated_at')
    .eq('house_id', house.id)
    .order('name', { ascending: true })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data ?? []
})
