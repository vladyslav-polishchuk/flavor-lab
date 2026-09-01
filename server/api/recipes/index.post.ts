import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { recipeInputSchema } from '../../utils/schemas'
import { upsertIngredientPrice } from '../../utils/prices'
import { resolveIngredients } from '../../utils/ingredients'

export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)

  // Validate all external input before touching the database.
  const body = recipeInputSchema.parse(await readBody(event))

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

  // Resolve each ingredient name to a canonical catalog id (creating rows as
  // needed) so recipe lines reference `ingredient_id` instead of free text.
  const ingredientIds = await resolveIngredients(
    client,
    house.id,
    body.ingredients.map((ing) => ing.name),
  )

  if (body.ingredients.length > 0) {
    const rows = body.ingredients.map((ing) => ({
      recipe_id: recipe.id,
      ingredient_id: ingredientIds.get(ing.name.trim().toLowerCase())!,
      quantity: ing.quantity ?? null,
      unit: ing.unit ?? null,
    }))
    const { error: ingError } = await client.from('recipe_ingredients').insert(rows)
    if (ingError) throw createError({ statusCode: 500, statusMessage: ingError.message })
  }

  // Reusable prices: any ingredient with a price becomes/updates a house-scoped
  // catalog entry, so the same price applies to every recipe using that
  // ingredient. Pass the already-resolved id to avoid re-resolving.
  for (const ing of body.ingredients) {
    if (ing.price !== null && ing.price !== undefined) {
      await upsertIngredientPrice(client, house.id, {
        name: ing.name,
        ingredientId: ingredientIds.get(ing.name.trim().toLowerCase()),
        price: ing.price,
        quantity: ing.priceQuantity ?? 1,
        unit: ing.priceUnit ?? ing.unit ?? null,
      })
    }
  }

  return { id: recipe.id }
})
