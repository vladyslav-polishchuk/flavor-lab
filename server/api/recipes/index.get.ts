import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'
import { estimateRecipeCost, priceIndex, type CatalogPrice } from '../../utils/prices'
import { canCookRecipe, cookCounts, stockIndex } from '../../utils/cooking'

export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('recipes')
    .select(
      'id, title, description, servings, cooking_time_minutes, reheat_time_minutes, created_at, image_paths, recipe_ingredients(ingredient_id, quantity, unit)',
    )
    .eq('house_id', house.id)
    .order('created_at', { ascending: false })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  // Load the house price catalog once (prices live on ingredient rows) and
  // estimate each recipe's cost. Only rows with a price set are priceable.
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

  // Pantry stock (for the "cook now" highlight) and cook history (for the
  // per-recipe counters) are loaded once for the whole house.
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
  if (logsErr) throw createError({ statusCode: 500, statusMessage: logsErr.message })
  const cookLogs = logs ?? []
  const now = new Date()

  const toUrl = (path: string) =>
    client.storage.from('recipe-images').getPublicUrl(path).data.publicUrl

  return (data ?? []).map((r: any) => {
    const lines = (r.recipe_ingredients ?? []).map((ri: any) => ({
      ingredientId: ri.ingredient_id,
      quantity: ri.quantity,
      unit: ri.unit,
    }))
    const { total, partial, priced } = estimateRecipeCost(lines, index)
    const counts = cookCounts(cookLogs, r.id, now)
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      servings: r.servings,
      cookingTimeMinutes: r.cooking_time_minutes,
      reheatTimeMinutes: r.reheat_time_minutes,
      created_at: r.created_at,
      ingredientCount: lines.length,
      // Only surface a cost when the catalog can price at least one ingredient.
      estimatedCost: hasCatalog && priced > 0 ? total : null,
      costIsPartial: partial,
      currency: house.currency,
      imageUrls: (r.image_paths ?? []).map(toUrl),
      // Whether current stock covers every measurable ingredient.
      canCookNow: canCookRecipe(lines, stock),
      cookedThisMonth: counts.thisMonth,
      cookedTotal: counts.total,
    }
  })
})
