import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { recipeInputSchema } from '../../utils/schemas'
import { upsertIngredientPrice } from '../../utils/prices'

export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')

  const body = recipeInputSchema.parse(await readBody(event))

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
  const { error: delError } = await client.from('ingredients').delete().eq('recipe_id', id)
  if (delError) throw createError({ statusCode: 500, statusMessage: delError.message })

  if (body.ingredients.length > 0) {
    const rows = body.ingredients.map((ing) => ({
      recipe_id: id,
      name: ing.name,
      quantity: ing.quantity ?? null,
      unit: ing.unit ?? null,
    }))
    const { error: insError } = await client.from('ingredients').insert(rows)
    if (insError) throw createError({ statusCode: 500, statusMessage: insError.message })
  }

  // Reusable prices: any ingredient with a price becomes/updates a house-scoped
  // catalog entry, so the same price applies to every recipe using that name.
  for (const ing of body.ingredients) {
    if (ing.price !== null && ing.price !== undefined) {
      await upsertIngredientPrice(client, house.id, {
        name: ing.name,
        price: ing.price,
        quantity: ing.priceQuantity ?? 1,
        unit: ing.priceUnit ?? ing.unit ?? null,
      })
    }
  }

  return { id }
})
