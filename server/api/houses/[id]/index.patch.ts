import { getClient, requireUser } from '../../../utils/db'
import { housePatchSchema } from '../../../utils/schemas'
import { normalizeMealPortions } from '#shared/utils/mealPortions'

// Update a house's name, currency and/or who usually eats which meal. RLS ensures only owners can update.
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const houseId = getRouterParam(event, 'id')
  const body = housePatchSchema.parse(await readBody(event))

  const patch: Record<string, unknown> = {}
  if (body.name !== undefined) patch.name = body.name
  if (body.currency !== undefined) patch.currency = body.currency
  if (body.mealPortions !== undefined) patch.meal_portions = body.mealPortions

  const { data, error } = await client
    .from('houses')
    .update(patch)
    .eq('id', houseId)
    .select('id, name, currency, meal_portions')
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) {
    throw createError({ statusCode: 403, statusMessage: 'Only owners can edit this house.' })
  }

  return { ...data, mealPortions: normalizeMealPortions(data.meal_portions) }
})
