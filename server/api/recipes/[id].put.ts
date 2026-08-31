import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { recipeInputSchema } from '../../utils/schemas'

export default defineEventHandler(async (event) => {
  await requireOwnerHouse(event)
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

  return { id }
})
