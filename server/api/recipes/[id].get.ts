import { getClient, requireUser } from '../../utils/db'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')

  const { data, error } = await client
    .from('recipes')
    .select('id, title, description, instructions, servings, created_at, image_paths, ingredients(id, name, quantity, unit)')
    .eq('id', id)
    .single()

  if (error) throw createError({ statusCode: 404, statusMessage: 'Recipe not found' })

  const imagePaths: string[] = data.image_paths ?? []
  const imageUrls = imagePaths.map(
    (path) => client.storage.from('recipe-images').getPublicUrl(path).data.publicUrl,
  )

  return { ...data, imagePaths, imageUrls }
})
