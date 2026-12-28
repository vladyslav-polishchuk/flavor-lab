import type { TablesUpdate } from '#shared/types/database.types'
import { defaultPortions } from '#shared/utils/mealPortions'
import { toCycleDate } from '#shared/utils/mealCycle'
import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import {
  cookingEntryOf,
  nextPosition,
  normalizeBatch,
  readMealPlanEntry,
} from '../../utils/mealPlan'
import { mealPlanEntryPatchSchema } from '../../utils/schemas'
import { requireRouterParam } from '../../utils/params'

/**
 * Change an entry:
 *  - move it to another day (a real day, mapped onto the two-week cycle)
 *    and/or meal slot, placing it last there. A dish
 *    whose portions followed the old slot's default takes the new slot's
 *    default (a weekday lunch for one moved to dinner is for two);
 *  - set how many people eat it (`portions`);
 *  - make it leftovers of an earlier cooking (`leftoverOf`), or cook it here
 *    (`leftoverOf: null`). A cooking turned into leftovers hands its own
 *    leftover meals over to the batch it joins.
 * Afterwards the batch's cooking is its earliest meal again (see
 * `normalizeBatch`), e.g. after moving a leftover before the cooking.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = requireRouterParam(event, 'id')
  const body = mealPlanEntryPatchSchema.parse(await readBody(event))

  const { data: current, error: findErr } = await client
    .from('meal_plan_entries')
    .select('id, date, meal, recipe_id, leftover_of, portions')
    .eq('id', id)
    .eq('house_id', house.id)
    .maybeSingle()
  if (findErr) throw createError({ statusCode: 500, statusMessage: findErr.message })
  if (!current) throw createError({ statusCode: 404, statusMessage: 'Entry not found' })
  if (!current.recipe_id && (body.portions !== undefined || body.leftoverOf !== undefined)) {
    throw createError({ statusCode: 400, statusMessage: 'Only a dish has portions or leftovers' })
  }

  const patch: TablesUpdate<'meal_plan_entries'> = {}

  const date = body.date ? toCycleDate(body.date) : current.date
  const meal = body.meal ?? current.meal
  const moved = date !== current.date || meal !== current.meal
  if (moved) {
    patch.date = date
    patch.meal = meal
    patch.position = await nextPosition(client, house.id, date, meal)
    if (
      current.portions !== null &&
      current.portions === defaultPortions(house.mealPortions, current.date, current.meal)
    ) {
      patch.portions = defaultPortions(house.mealPortions, date, meal)
    }
  }
  if (body.portions !== undefined) patch.portions = body.portions

  let cookId: string | null = current.leftover_of
  if (body.leftoverOf === null) {
    patch.leftover_of = null
    cookId = null
  } else if (body.leftoverOf !== undefined) {
    const cook = await cookingEntryOf(client, house.id, body.leftoverOf)
    if (!cook || cook.recipe_id !== current.recipe_id) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Leftovers must come from the same dish',
      })
    }
    if (cook.id === current.id) {
      throw createError({ statusCode: 400, statusMessage: 'A dish cannot be leftovers of itself' })
    }
    // This entry's own leftovers join the batch it becomes part of.
    const { error: moveErr } = await client
      .from('meal_plan_entries')
      .update({ leftover_of: cook.id })
      .eq('house_id', house.id)
      .eq('leftover_of', current.id)
    if (moveErr) throw createError({ statusCode: 500, statusMessage: moveErr.message })
    patch.leftover_of = cook.id
    cookId = cook.id
  }

  if (Object.keys(patch).length) {
    const { error } = await client
      .from('meal_plan_entries')
      .update(patch)
      .eq('id', id)
      .eq('house_id', house.id)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  }

  if (current.recipe_id && (moved || body.leftoverOf !== undefined)) {
    await normalizeBatch(client, house.id, cookId ?? current.id)
  }

  return readMealPlanEntry(client, house, id, body.date)
})
