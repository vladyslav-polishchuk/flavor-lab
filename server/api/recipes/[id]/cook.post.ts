import { getClient, requireUser } from '../../../utils/db'
import { requireOwnerHouse } from '../../../utils/house'
import { cookCounts } from '../../../utils/cooking'
import { convertQuantity } from '../../../utils/units'

/**
 * Mark a recipe as just cooked: decrement pantry stock by the recipe amounts
 * and record a cook-log entry.
 *
 * Stock is clamped at 0 for shortfalls and lines whose units are incompatible
 * with the stock unit (or that have no measurable quantity) are skipped, so the
 * action never blocks. The cook-log row is what powers the "this month" and
 * total counters.
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  const id = getRouterParam(event, 'id')

  // Confirm the recipe belongs to the active house and load its lines.
  const { data: recipe, error: recipeErr } = await client
    .from('recipes')
    .select('id, house_id, recipe_ingredients(ingredient_id, quantity, unit)')
    .eq('id', id)
    .eq('house_id', house.id)
    .single()
  if (recipeErr || !recipe) {
    throw createError({ statusCode: 404, statusMessage: 'Recipe not found' })
  }

  const lines = (recipe.recipe_ingredients ?? []) as Array<{
    ingredient_id: string
    quantity: number | null
    unit: string | null
  }>

  // Decrement stock per line (read-modify-write, mirroring applyStock in db.ts).
  for (const line of lines) {
    if (
      !line.ingredient_id ||
      line.quantity === null ||
      line.quantity === undefined ||
      line.quantity <= 0
    ) {
      continue
    }

    const { data: existing, error: selectErr } = await client
      .from('ingredients')
      .select('stock_quantity, stock_unit')
      .eq('id', line.ingredient_id)
      .eq('house_id', house.id)
      .maybeSingle()
    if (selectErr) throw createError({ statusCode: 500, statusMessage: selectErr.message })
    if (!existing) continue

    const needed = convertQuantity(line.quantity, line.unit, existing.stock_unit)
    // Skip lines we can't safely convert (incompatible units / unknown unit).
    if (needed === null) continue

    const nextQty = Math.max(0, Number(existing.stock_quantity ?? 0) - needed)
    const { error: updateErr } = await client
      .from('ingredients')
      .update({ stock_quantity: nextQty })
      .eq('id', line.ingredient_id)
      .eq('house_id', house.id)
    if (updateErr) throw createError({ statusCode: 500, statusMessage: updateErr.message })
  }

  const { error: logErr } = await client
    .from('cook_logs')
    .insert({ house_id: house.id, recipe_id: id, created_by: user.id })
  if (logErr) throw createError({ statusCode: 500, statusMessage: logErr.message })

  // Return fresh counters so the client can update without a full refetch.
  const { data: logs, error: logsErr } = await client
    .from('cook_logs')
    .select('recipe_id, cooked_at')
    .eq('house_id', house.id)
    .eq('recipe_id', id)
  if (logsErr) throw createError({ statusCode: 500, statusMessage: logsErr.message })

  const counts = cookCounts(logs ?? [], id as string)
  return { cookedThisMonth: counts.thisMonth, cookedTotal: counts.total }
})
