import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { ingredientPriceSchema } from '../../utils/schemas'
import { upsertIngredientPrice } from '../../utils/prices'

// Upsert an ingredient price by name (owner only). Reused across recipes: the
// price is stored once per house and applies wherever that name appears.
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const body = ingredientPriceSchema.parse(await readBody(event))

  await upsertIngredientPrice(client, house.id, body)

  const { data, error } = await client
    .from('ingredient_prices')
    .select('id, name, price, quantity, unit, updated_at')
    .eq('house_id', house.id)
    .ilike('name', body.name.trim())
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data
})
