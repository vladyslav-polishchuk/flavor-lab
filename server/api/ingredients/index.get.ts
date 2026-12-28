import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'
import { INGREDIENT_COLUMNS, shapeIngredient } from '../../utils/ingredients'

export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('ingredients')
    .select(INGREDIENT_COLUMNS)
    .eq('house_id', house.id)
    .order('name', { ascending: true })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return (data ?? []).map(shapeIngredient)
})
