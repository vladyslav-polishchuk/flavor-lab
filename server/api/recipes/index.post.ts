import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { recipeInputSchema } from '../../utils/schemas'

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
      image_paths: body.imagePaths,
    })
    .select('id')
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  if (body.ingredients.length > 0) {
    const rows = body.ingredients.map((ing) => ({
      recipe_id: recipe.id,
      name: ing.name,
      quantity: ing.quantity ?? null,
      unit: ing.unit ?? null,
    }))
    const { error: ingError } = await client.from('ingredients').insert(rows)
    if (ingError) throw createError({ statusCode: 500, statusMessage: ingError.message })
  }

  return { id: recipe.id }
})
