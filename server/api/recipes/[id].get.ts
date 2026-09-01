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
    .select('id, title, description, instructions, servings, cooking_time_minutes, created_at, image_paths, recipe_ingredients(id, ingredient_id, quantity, unit, ingredients(name))')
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
    return {
      id: ri.id,
      name: ri.ingredients?.name ?? null,
      quantity: ri.quantity,
      unit: ri.unit,
      // Catalog price reference for inline auto-fill in the form and for
      // rendering the full calculation (price per priceQuantity priceUnit).
      priceValue: entry?.price ?? null,
      priceQuantity: entry?.quantity ?? null,
      priceUnit: entry?.unit ?? null,
      // Estimated cost of this line in the recipe (unit-converted).
      cost: ingredientCost(line, index),
    }
  })

  const { total, partial, priced } = estimateRecipeCost(lines, index)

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
