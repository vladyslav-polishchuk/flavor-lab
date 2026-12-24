import { randomUUID } from 'node:crypto'
import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { addDays, clearRange, daysBetween } from '../../utils/mealPlan'
import { mealPlanCopySchema } from '../../utils/schemas'

/**
 * Copy a block of days onto another block (e.g. last two weeks → these two
 * weeks), keeping each dish on the same weekday and meal. The target days are
 * replaced, so copying twice never doubles the menu. When the source is empty
 * nothing is touched.
 *
 * Leftovers stay leftovers of the copied cooking. A leftover whose cooking is
 * outside the copied days is cooked in the copy instead, so its ingredients
 * still end up on a shopping list.
 */
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const { sourceFrom, targetFrom, days } = mealPlanCopySchema.parse(await readBody(event))

  const sourceTo = addDays(sourceFrom, days - 1)
  const targetTo = addDays(targetFrom, days - 1)
  const offset = daysBetween(sourceFrom, targetFrom)
  if (offset === 0) return { count: 0 }

  // Read the source first: the ranges may overlap, and the target is cleared below.
  const { data: source, error: readErr } = await client
    .from('meal_plan_entries')
    .select('id, date, meal, recipe_id, ingredient_id, quantity, unit, position, leftover_of, portions')
    .eq('house_id', house.id)
    .gte('date', sourceFrom)
    .lte('date', sourceTo)
  if (readErr) throw createError({ statusCode: 500, statusMessage: readErr.message })
  if (!source?.length) return { count: 0 }

  await clearRange(client, house.id, targetFrom, targetTo)

  const newIds = new Map(source.map((e) => [e.id, randomUUID()]))
  const rows = source.map((e) => ({
    id: newIds.get(e.id)!,
    house_id: house.id,
    date: addDays(e.date, offset),
    meal: e.meal,
    recipe_id: e.recipe_id,
    ingredient_id: e.ingredient_id,
    quantity: e.quantity,
    unit: e.unit,
    position: e.position,
    portions: e.portions,
    leftover_of: e.leftover_of ? (newIds.get(e.leftover_of) ?? null) : null,
  }))
  // Cooking first: a leftover can only point at a row that already exists.
  const cooking = rows.filter((r) => !r.leftover_of)
  const leftovers = rows.filter((r) => r.leftover_of)
  for (const batch of [cooking, leftovers]) {
    if (!batch.length) continue
    const { error: insErr } = await client.from('meal_plan_entries').insert(batch)
    if (insErr) throw createError({ statusCode: 500, statusMessage: insErr.message })
  }

  return { count: rows.length }
})
