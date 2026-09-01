import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'

export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('shopping_list_items')
    .select('id, quantity, unit, checked, source, created_at, ingredients(name)')
    .eq('house_id', house.id)
    .order('checked', { ascending: true })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  // Flatten to the name-based shape the client expects, sorted by name.
  return (data ?? [])
    .map((item: any) => ({
      id: item.id,
      name: item.ingredients?.name ?? '',
      quantity: item.quantity,
      unit: item.unit,
      checked: item.checked,
      source: item.source,
      created_at: item.created_at,
    }))
    .sort((a, b) => Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name))
})
