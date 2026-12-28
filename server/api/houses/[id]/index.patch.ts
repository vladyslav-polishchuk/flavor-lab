import type { TablesUpdate } from '#shared/types/database.types'
import { getClient, requireUser } from '../../../utils/db'
import { housePatchSchema } from '../../../utils/schemas'
import { normalizeMealPortions } from '#shared/utils/mealPortions'
import { requireRouterParam } from '../../../utils/params'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const client = await getClient(event)
  const houseId = requireRouterParam(event, 'id')
  const body = housePatchSchema.parse(await readBody(event))

  const patch: TablesUpdate<'houses'> = {}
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
