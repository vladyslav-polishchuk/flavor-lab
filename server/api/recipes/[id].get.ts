import { getClient, requireUser } from '../../utils/db'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')

  const { data, error } = await client
    .from('recipes')
    .select('id, title, description, instructions, created_at, ingredients(id, name, quantity, unit)')
    .eq('id', id)
    .single()

  if (error) throw createError({ statusCode: 404, statusMessage: 'Recipe not found' })

  return data
})
