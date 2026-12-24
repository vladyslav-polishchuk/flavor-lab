import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { ingredientPatchSchema } from '../../utils/schemas'
import { INGREDIENT_COLUMNS, packPatch, shapeIngredient, snackPatch } from '../../utils/ingredients'
import { translateInBackground } from '../../utils/translations'

// Update an ingredient's name translations, stock, price, pack size, shelf-life, category and/or snack facets (owner only).
// Used by the Pantry page for quantity +/- on cards and the edit dialog.
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')
  const body = ingredientPatchSchema.parse(await readBody(event))

  const patch: Record<string, unknown> = {}
  if (body.translations !== undefined) patch.translations = body.translations
  if (body.stockQuantity !== undefined) patch.stock_quantity = body.stockQuantity
  if (body.stockUnit !== undefined) patch.stock_unit = body.stockUnit ?? null
  if (body.price !== undefined) patch.price = body.price // null clears the price
  if (body.priceQuantity !== undefined) patch.price_quantity = body.priceQuantity
  if (body.priceUnit !== undefined) patch.price_unit = body.priceUnit ?? null
  if (body.shelfLifeDays !== undefined) patch.shelf_life_days = body.shelfLifeDays // null clears it
  if (body.category !== undefined) patch.category = body.category // null clears it
  Object.assign(patch, snackPatch(body), packPatch(body))

  const { data, error } = await client
    .from('ingredients')
    .update(patch)
    .eq('id', id)
    .eq('house_id', house.id)
    .select(INGREDIENT_COLUMNS)
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  // A language cleared in the edit is translated again.
  if (body.translations !== undefined) translateInBackground(event, client, house.id)
  return shapeIngredient(data)
})
