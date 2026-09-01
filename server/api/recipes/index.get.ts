import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'
import { estimateRecipeCost, priceIndex, type CatalogPrice } from '../../utils/prices'

export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('recipes')
    .select('id, title, description, servings, cooking_time_minutes, created_at, image_paths, ingredients(name, quantity, unit)')
    .eq('house_id', house.id)
    .order('created_at', { ascending: false })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  // Load the house price catalog once and estimate each recipe's cost.
  const { data: prices, error: priceErr } = await client
    .from('ingredient_prices')
    .select('name, price, quantity, unit')
    .eq('house_id', house.id)
  if (priceErr) throw createError({ statusCode: 500, statusMessage: priceErr.message })

  const index = priceIndex((prices ?? []) as CatalogPrice[])
  const hasCatalog = (prices ?? []).length > 0

  const toUrl = (path: string) =>
    client.storage.from('recipe-images').getPublicUrl(path).data.publicUrl

  return (data ?? []).map((r: any) => {
    const ingredients = r.ingredients ?? []
    const { total, partial, priced } = estimateRecipeCost(ingredients, index)
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      servings: r.servings,
      cookingTimeMinutes: r.cooking_time_minutes,
      created_at: r.created_at,
      ingredientCount: ingredients.length,
      // Only surface a cost when the catalog can price at least one ingredient.
      estimatedCost: hasCatalog && priced > 0 ? total : null,
      costIsPartial: partial,
      currency: house.currency,
      imageUrls: (r.image_paths ?? []).map(toUrl),
    }
  })
})
