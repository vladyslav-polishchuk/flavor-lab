import { getClient, requireUser } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'
import {
  estimateRecipeCost,
  ingredientCost,
  priceIndex,
  type CatalogPrice,
} from '../../utils/prices'
import { canCookRecipe, cookCounts, stockIndex } from '../../utils/cooking'
import { convertQuantity } from '../../utils/units'
import { cleanTranslations } from '../../utils/translations'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const house = await getActiveHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')

  const { data, error } = await client
    .from('recipes')
    .select(
      'id, title, description, instructions, servings, cooking_time_minutes, reheat_time_minutes, created_at, image_paths, video_url, recipe_ingredients(id, ingredient_id, quantity, unit, ingredients(name, translations))',
    )
    .eq('id', id)
    .single()

  if (error) throw createError({ statusCode: 404, statusMessage: 'Recipe not found' })

  const imagePaths: string[] = data.image_paths ?? []
  const imageUrls = imagePaths.map(
    (path) => client.storage.from('recipe-images').getPublicUrl(path).data.publicUrl,
  )

  // Prices live on the ingredient rows; load the house catalog for per-ingredient
  // + total costs. Only rows with a price set are priceable.
  const { data: prices, error: priceErr } = await client
    .from('ingredients')
    .select('id, price, price_quantity, price_unit')
    .eq('house_id', house.id)
    .not('price', 'is', null)
  if (priceErr) throw createError({ statusCode: 500, statusMessage: priceErr.message })

  const index = priceIndex(
    (prices ?? []).map((p: any) => ({
      ingredientId: p.id,
      price: p.price,
      quantity: p.price_quantity,
      unit: p.price_unit,
    })) as CatalogPrice[],
  )
  const hasCatalog = (prices ?? []).length > 0

  // Pantry stock (for the "cook now" state / per-line availability) and cook
  // history (for the counters).
  const { data: stockRows, error: stockErr } = await client
    .from('ingredients')
    .select('id, stock_quantity, stock_unit')
    .eq('house_id', house.id)
  if (stockErr) throw createError({ statusCode: 500, statusMessage: stockErr.message })
  const stock = stockIndex(stockRows ?? [])

  const { data: logs, error: logsErr } = await client
    .from('cook_logs')
    .select('recipe_id, cooked_at')
    .eq('house_id', house.id)
    .eq('recipe_id', id)
  if (logsErr) throw createError({ statusCode: 500, statusMessage: logsErr.message })
  const counts = cookCounts(logs ?? [], id as string)

  // Flatten the recipe lines to the name-based shape the client expects, while
  // pricing by canonical ingredient id.
  const lines = (data.recipe_ingredients ?? []).map((ri: any) => ({
    ingredientId: ri.ingredient_id,
    quantity: ri.quantity,
    unit: ri.unit,
  }))

  const ingredients = (data.recipe_ingredients ?? []).map((ri: any) => {
    const line = { ingredientId: ri.ingredient_id, quantity: ri.quantity, unit: ri.unit }
    const entry = index.get(ri.ingredient_id)
    // Whether current stock covers this line. Lines without a measurable
    // quantity are considered available.
    const stockEntry = stock.get(ri.ingredient_id)
    let inStock = true
    if (ri.quantity !== null && ri.quantity !== undefined && ri.quantity > 0) {
      const needed = stockEntry ? convertQuantity(ri.quantity, ri.unit, stockEntry.unit) : null
      inStock = needed !== null && stockEntry !== undefined && stockEntry.quantity >= needed
    }
    return {
      id: ri.id,
      ingredientId: ri.ingredient_id,
      name: ri.ingredients?.name ?? null,
      translations: cleanTranslations(ri.ingredients?.translations),
      quantity: ri.quantity,
      unit: ri.unit,
      // Catalog price reference for inline auto-fill in the form and for
      // rendering the full calculation (price per priceQuantity priceUnit).
      priceValue: entry?.price ?? null,
      priceQuantity: entry?.quantity ?? null,
      priceUnit: entry?.unit ?? null,
      // Estimated cost of this line in the recipe (unit-converted).
      cost: ingredientCost(line, index),
      inStock,
    }
  })

  const { total, partial, priced } = estimateRecipeCost(lines, index)

  return {
    ...data,
    // Expose camelCase alongside the raw snake_case column for the client.
    cookingTimeMinutes: data.cooking_time_minutes,
    reheatTimeMinutes: data.reheat_time_minutes,
    videoUrl: data.video_url,
    ingredients,
    imagePaths,
    imageUrls,
    estimatedCost: hasCatalog && priced > 0 ? total : null,
    costIsPartial: partial,
    currency: house.currency,
    canCookNow: canCookRecipe(lines, stock),
    cookedThisMonth: counts.thisMonth,
    cookedTotal: counts.total,
  }
})
