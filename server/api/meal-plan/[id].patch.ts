import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { MEAL_PLAN_SELECT, nextPosition, toMealPlanEntry } from '../../utils/mealPlan'
import { mealPlanEntryPatchSchema } from '../../utils/schemas'

/** Move an entry to another day and/or meal slot, placing it last there. */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')
  const body = mealPlanEntryPatchSchema.parse(await readBody(event))

  const { data: current, error: findErr } = await client
    .from('meal_plan_entries')
    .select('date, meal')
    .eq('id', id)
    .eq('house_id', house.id)
    .maybeSingle()
  if (findErr) throw createError({ statusCode: 500, statusMessage: findErr.message })
  if (!current) throw createError({ statusCode: 404, statusMessage: 'Entry not found' })

  const date = body.date ?? current.date
  const meal = body.meal ?? current.meal
  if (date === current.date && meal === current.meal) {
    // Dropped back onto its own slot: nothing to do.
    const { data } = await client.from('meal_plan_entries').select(MEAL_PLAN_SELECT).eq('id', id).single()
    return toMealPlanEntry(client, data)
  }

  const { data, error } = await client
    .from('meal_plan_entries')
    .update({ date, meal, position: await nextPosition(client, house.id, date, meal) })
    .eq('id', id)
    .eq('house_id', house.id)
    .select(MEAL_PLAN_SELECT)
    .single()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return toMealPlanEntry(client, data)
})
