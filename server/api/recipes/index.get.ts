import { getClient } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'

export default defineEventHandler(async (event) => {
  const house = await getActiveHouse(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('recipes')
    .select('id, title, description, servings, created_at, image_paths, ingredients(count)')
    .eq('house_id', house.id)
    .order('created_at', { ascending: false })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  const toUrl = (path: string) =>
    client.storage.from('recipe-images').getPublicUrl(path).data.publicUrl

  return (data ?? []).map((r: any) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    servings: r.servings,
    created_at: r.created_at,
    ingredientCount: r.ingredients?.[0]?.count ?? 0,
    imageUrls: (r.image_paths ?? []).map(toUrl),
  }))
})
