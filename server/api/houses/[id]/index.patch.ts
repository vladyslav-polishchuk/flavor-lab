import { getClient, requireUser } from '../../../utils/db'
import { houseNameSchema } from '../../../utils/schemas'

// Rename a house. RLS ensures only owners can update.
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const houseId = getRouterParam(event, 'id')
  const body = houseNameSchema.parse(await readBody(event))

  const { data, error } = await client
    .from('houses')
    .update({ name: body.name })
    .eq('id', houseId)
    .select('id, name')
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) {
    throw createError({ statusCode: 403, statusMessage: 'Only owners can rename this house.' })
  }

  return data
})
