import { getClient, requireUser } from '../../utils/db'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('recipes')
    .select('id, title, description, created_at, ingredients(count)')
    .order('created_at', { ascending: false })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return (data ?? []).map((r: any) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    created_at: r.created_at,
    ingredientCount: r.ingredients?.[0]?.count ?? 0,
  }))
})
