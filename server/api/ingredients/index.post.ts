import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { ingredientCreateSchema } from '../../utils/schemas'
import { INGREDIENT_COLUMNS, packPatch, resolveIngredient, shapeIngredient, snackPatch } from '../../utils/ingredients'
import { translateInBackground } from '../../utils/translations'

// Add/resolve an ingredient by name (owner only) and optionally set its stock,
// price and shelf-life facets. Creating a recipe reference already
// creates the row via resolveIngredient; this is the manual "New ingredient"
// dialog on the Pantry page.
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const body = ingredientCreateSchema.parse(await readBody(event))

  const ingredientId = await resolveIngredient(client, house.id, body.name)

  const patch: Record<string, unknown> = {}
  if (body.translations !== undefined) patch.translations = body.translations
  if (body.stockQuantity !== undefined && body.stockQuantity !== null) {
    patch.stock_quantity = body.stockQuantity
  }
  if (body.stockUnit !== undefined) patch.stock_unit = body.stockUnit ?? null
  if (body.price !== undefined) patch.price = body.price // null clears the price
  if (body.priceQuantity !== undefined && body.priceQuantity !== null) {
    patch.price_quantity = body.priceQuantity
  }
  if (body.priceUnit !== undefined) patch.price_unit = body.priceUnit ?? null
  if (body.shelfLifeDays !== undefined) patch.shelf_life_days = body.shelfLifeDays
  if (body.category !== undefined) patch.category = body.category // null clears it
  Object.assign(patch, snackPatch(body), packPatch(body))

  if (Object.keys(patch).length > 0) {
    const { error } = await client
      .from('ingredients')
      .update(patch)
      .eq('id', ingredientId)
      .eq('house_id', house.id)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  }

  const { data, error } = await client
    .from('ingredients')
    .select(INGREDIENT_COLUMNS)
    .eq('id', ingredientId)
    .single()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  translateInBackground(event, client, house.id)
  return shapeIngredient(data)
})
