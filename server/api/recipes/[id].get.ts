import { getClient, requireUser } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'
import {
  estimateRecipeCost,
  ingredientCost,
  priceIndex,
  type CatalogPrice,
} from '../../utils/prices'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const house = await getActiveHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')

  const { data, error } = await client
    .from('recipes')
    .select('id, title, description, instructions, servings, cooking_time_minutes, created_at, image_paths, ingredients(id, name, quantity, unit)')
    .eq('id', id)
    .single()

  if (error) throw createError({ statusCode: 404, statusMessage: 'Recipe not found' })

  const imagePaths: string[] = data.image_paths ?? []
  const imageUrls = imagePaths.map(
    (path) => client.storage.from('recipe-images').getPublicUrl(path).data.publicUrl,
  )

  // Resolve prices from the house catalog for per-ingredient + total costs.
  const { data: prices, error: priceErr } = await client
    .from('ingredient_prices')
    .select('name, price, quantity, unit')
    .eq('house_id', house.id)
  if (priceErr) throw createError({ statusCode: 500, statusMessage: priceErr.message })

  const index = priceIndex((prices ?? []) as CatalogPrice[])
  const hasCatalog = (prices ?? []).length > 0

  const ingredients = (data.ingredients ?? []).map((ing: any) => {
    const entry = index.get((ing.name ?? '').trim().toLowerCase())
    return {
      ...ing,
      // Catalog price reference for inline auto-fill in the form and for
      // rendering the full calculation (price per priceQuantity priceUnit).
      priceValue: entry?.price ?? null,
      priceQuantity: entry?.quantity ?? null,
      priceUnit: entry?.unit ?? null,
      // Estimated cost of this line in the recipe (unit-converted).
      cost: ingredientCost(ing, index),
    }
  })

  const { total, partial, priced } = estimateRecipeCost(data.ingredients ?? [], index)

  return {
    ...data,
    // Expose camelCase alongside the raw snake_case column for the client.
    cookingTimeMinutes: data.cooking_time_minutes,
    ingredients,
    imagePaths,
    imageUrls,
    estimatedCost: hasCatalog && priced > 0 ? total : null,
    costIsPartial: partial,
    currency: house.currency,
  }
})
