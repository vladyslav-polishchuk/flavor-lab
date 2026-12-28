import type { TablesUpdate } from '#shared/types/database.types'
import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { ingredientPatchSchema } from '../../utils/schemas'
import { INGREDIENT_COLUMNS, packPatch, shapeIngredient, snackPatch } from '../../utils/ingredients'
import { requireRouterParam } from '../../utils/params'

export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = requireRouterParam(event, 'id')
  const body = ingredientPatchSchema.parse(await readBody(event))

  const patch: TablesUpdate<'ingredients'> = {}
  if (body.translations !== undefined) patch.translations = body.translations
  if (body.stockQuantity !== undefined) patch.stock_quantity = body.stockQuantity
  if (body.stockUnit !== undefined) patch.stock_unit = body.stockUnit ?? null
  if (body.price !== undefined) patch.price = body.price
  if (body.priceQuantity !== undefined) patch.price_quantity = body.priceQuantity
  if (body.priceUnit !== undefined) patch.price_unit = body.priceUnit ?? null
  if (body.shelfLifeDays !== undefined) patch.shelf_life_days = body.shelfLifeDays
  if (body.category !== undefined) patch.category = body.category
  Object.assign(patch, snackPatch(body), packPatch(body))

  const { data, error } = await client
    .from('ingredients')
    .update(patch)
    .eq('id', id)
    .eq('house_id', house.id)
    .select(INGREDIENT_COLUMNS)
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return shapeIngredient(data)
})
