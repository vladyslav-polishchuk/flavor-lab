import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { recipeInputSchema } from '../../utils/schemas'
import { upsertIngredientPrice } from '../../utils/prices'
import { resolveIngredientLines } from '../../utils/ingredients'
import { translateInBackground } from '../../utils/translations'

export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)

  // Validate all external input before touching the database.
  const body = recipeInputSchema.parse(await readBody(event))

  // Each line's catalog id: picked ingredients are checked against the house,
  // new names get a catalog row. Done first so an unknown id rejects the
  // request before the recipe exists.
  const ingredientIds = await resolveIngredientLines(client, house.id, body.ingredients)

  const { data: recipe, error } = await client
    .from('recipes')
    .insert({
      house_id: house.id,
      title: body.title,
      description: body.description ?? null,
      instructions: body.instructions ?? null,
      servings: body.servings ?? null,
      cooking_time_minutes: body.cookingTimeMinutes ?? null,
      image_paths: body.imagePaths,
    })
    .select('id')
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  if (body.ingredients.length > 0) {
    const rows = body.ingredients.map((ing, i) => ({
      recipe_id: recipe.id,
      ingredient_id: ingredientIds[i]!,
      quantity: ing.quantity ?? null,
      unit: ing.unit ?? null,
    }))
    const { error: ingError } = await client.from('recipe_ingredients').insert(rows)
    if (ingError) throw createError({ statusCode: 500, statusMessage: ingError.message })
  }

  // Reusable prices: a price entered on a line is stored on that ingredient,
  // so the same price applies to every recipe using it.
  for (const [i, ing] of body.ingredients.entries()) {
    if (ing.price !== null && ing.price !== undefined) {
      await upsertIngredientPrice(client, house.id, {
        name: ing.name,
        ingredientId: ingredientIds[i]!,
        price: ing.price,
        quantity: ing.priceQuantity ?? 1,
        unit: ing.priceUnit ?? ing.unit ?? null,
      })
    }
  }

  // Lines naming new ingredients created them: translate those names.
  if (body.ingredients.some((ing) => !ing.ingredientId)) translateInBackground(event, client, house.id)

  return { id: recipe.id }
})
