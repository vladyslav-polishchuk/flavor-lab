import { getClient, requireUser } from '../../utils/db'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)

  const { data, error } = await client
    .from('shopping_list_items')
    .select('id, name, quantity, unit, checked, created_at')
    .order('checked', { ascending: true })
    .order('name', { ascending: true })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data ?? []
})
