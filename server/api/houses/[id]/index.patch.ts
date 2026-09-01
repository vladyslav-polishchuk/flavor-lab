import { getClient, requireUser } from '../../../utils/db'
import { housePatchSchema } from '../../../utils/schemas'

// Update a house's name and/or currency. RLS ensures only owners can update.
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const houseId = getRouterParam(event, 'id')
  const body = housePatchSchema.parse(await readBody(event))

  const patch: Record<string, string> = {}
  if (body.name !== undefined) patch.name = body.name
  if (body.currency !== undefined) patch.currency = body.currency

  const { data, error } = await client
    .from('houses')
    .update(patch)
    .eq('id', houseId)
    .select('id, name, currency')
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) {
    throw createError({ statusCode: 403, statusMessage: 'Only owners can edit this house.' })
  }

  return data
})
