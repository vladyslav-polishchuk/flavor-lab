import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { recipeInputSchema } from '../../utils/schemas'
import { upsertIngredientPrice } from '../../utils/prices'
import { resolveIngredientLines } from '../../utils/ingredients'
import { translateInBackground } from '../../utils/translations'

export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')

  const body = recipeInputSchema.parse(await readBody(event))

  // Each line's catalog id: picked ingredients are checked against the house,
  // new names get a catalog row. Done first so an unknown id rejects the
  // request before the recipe is changed.
  const ingredientIds = await resolveIngredientLines(client, house.id, body.ingredients)

  const { error } = await client
    .from('recipes')
    .update({
      title: body.title,
      description: body.description ?? null,
      instructions: body.instructions ?? null,
      servings: body.servings ?? null,
      cooking_time_minutes: body.cookingTimeMinutes ?? null,
      image_paths: body.imagePaths,
    })
    .eq('id', id)

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  // Simplest correct approach: replace the ingredient set wholesale.
  const { error: delError } = await client.from('recipe_ingredients').delete().eq('recipe_id', id)
  if (delError) throw createError({ statusCode: 500, statusMessage: delError.message })

  if (body.ingredients.length > 0) {
    const rows = body.ingredients.map((ing, i) => ({
      recipe_id: id,
      ingredient_id: ingredientIds[i]!,
      quantity: ing.quantity ?? null,
      unit: ing.unit ?? null,
    }))
    const { error: insError } = await client.from('recipe_ingredients').insert(rows)
    if (insError) throw createError({ statusCode: 500, statusMessage: insError.message })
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

  return { id }
})
