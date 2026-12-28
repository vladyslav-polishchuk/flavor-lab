import type { SupabaseClient } from '@supabase/supabase-js'
import { compareSlots, defaultPortions } from '#shared/utils/mealPortions'
import { CYCLE_DAYS, fromCycleDate, toCycleDate } from '#shared/utils/mealCycle'
import type { ActiveHouse } from './activeHouse'
import { convertibleCost } from './units'
import { cleanTranslations } from './translations'
import type { NameTranslations } from '#shared/utils/locales'

/** Columns (with the joined recipe or product) every meal-plan route returns. */
export const MEAL_PLAN_SELECT =
  'id, date, meal, position, recipe_id, ingredient_id, quantity, unit, leftover_of, portions, ' +
  'recipes(id, title, image_paths, cooking_time_minutes, reheat_time_minutes, servings), ' +
  'ingredients(id, name, translations, icon, snack_kind, stock_quantity, price, price_quantity, price_unit)'

type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface MealPlanEntry {
  id: string
  date: string
  meal: Meal
  position: number
  recipe: {
    id: string
    title: string
    imageUrl: string | null
    cookingTimeMinutes: number | null
    /** How long the dish takes to warm up as leftovers; null when not set. */
    reheatTimeMinutes: number | null
    /** Portions one batch of the recipe makes; null when not set. */
    servings: number | null
  } | null
  /** A single product (e.g. a snack): which ingredient and how much of it. */
  ingredient: {
    id: string
    name: string
    translations: NameTranslations
    icon: string | null
    snackKind: 'snack' | 'treat' | null
    inStock: boolean
  } | null
  quantity: number | null
  unit: string | null
  /**
   * Estimated cost of a product entry from the ingredient's price; null when
   * it can't be priced (no price, no quantity, or incompatible units) and for
   * recipes (recipe costs come from the recipe list).
   */
  estimatedCost: number | null
  /** How many people eat this dish (recipe entries; null for products). */
  portions: number | null
  /** Leftovers: the entry where the dish is cooked. Null when cooked here. */
  leftoverOf: { id: string; date: string; meal: Meal } | null
  /**
   * The batch cooked here (recipe entries that aren't leftovers): how many
   * meals it feeds (this one included) and their portions in total, wherever
   * in the plan those meals are.
   */
  batch: { meals: number; portions: number } | null
}

interface BatchContext {
  sources: Map<string, { id: string; date: string; meal: Meal }>
  batches: Map<string, { meals: number; portions: number }>
}

function rowPortions(
  house: ActiveHouse,
  row: { recipe_id: string | null; portions: number | null; date: string; meal: string },
) {
  if (!row.recipe_id) return null
  return row.portions ?? defaultPortions(house.mealPortions, row.date, row.meal)
}

/**
 * Where the leftovers among `rows` are cooked, and the size of every batch
 * cooked in `rows`, including leftover meals outside them.
 */
async function loadBatchContext(
  client: SupabaseClient,
  house: ActiveHouse,
  rows: any[],
): Promise<BatchContext> {
  const byId = new Map(rows.map((r) => [r.id as string, r]))
  const cookIds = rows.filter((r) => r.recipe_id && !r.leftover_of).map((r) => r.id as string)
  const missingSources = [
    ...new Set(
      rows
        .map((r) => r.leftover_of as string | null)
        .filter((id): id is string => !!id && !byId.has(id)),
    ),
  ]

  const sources = new Map<string, { id: string; date: string; meal: Meal }>()
  for (const r of rows) sources.set(r.id, { id: r.id, date: r.date, meal: r.meal })
  if (missingSources.length) {
    const { data, error } = await client
      .from('meal_plan_entries')
      .select('id, date, meal')
      .eq('house_id', house.id)
      .in('id', missingSources)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    for (const r of data ?? []) sources.set(r.id, { id: r.id, date: r.date, meal: r.meal as Meal })
  }

  const batches = new Map<string, { meals: number; portions: number }>()
  for (const id of cookIds)
    batches.set(id, { meals: 1, portions: rowPortions(house, byId.get(id))! })
  if (cookIds.length) {
    const { data, error } = await client
      .from('meal_plan_entries')
      .select('id, date, meal, recipe_id, portions, leftover_of')
      .eq('house_id', house.id)
      .in('leftover_of', cookIds)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    for (const r of data ?? []) {
      const batch = batches.get(r.leftover_of!)
      if (!batch) continue
      batch.meals += 1
      batch.portions += rowPortions(house, r) ?? 0
    }
  }
  return { sources, batches }
}

export async function toMealPlanEntries(
  client: SupabaseClient,
  house: ActiveHouse,
  rows: any[],
): Promise<MealPlanEntry[]> {
  const ctx = await loadBatchContext(client, house, rows)
  return rows.map((row) => toMealPlanEntry(client, house, row, ctx))
}

/**
 * One `MEAL_PLAN_SELECT` row, re-read by id, in the shape the client expects,
 * shown in the cycle that holds the real day `near` (default: today).
 */
export async function readMealPlanEntry(
  client: SupabaseClient,
  house: ActiveHouse,
  id: string,
  near: string = new Date().toISOString().slice(0, 10),
): Promise<MealPlanEntry> {
  const { data, error } = await client
    .from('meal_plan_entries')
    .select(MEAL_PLAN_SELECT)
    .eq('id', id)
    .eq('house_id', house.id)
    .single()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  const entry = (await toMealPlanEntries(client, house, [data]))[0]!
  return onDay(entry, fromCycleDate(entry.date, near))
}

// --- The repeating cycle ---------------------------------------------------------
// Entries are stored on cycle days (see `#shared/utils/mealCycle`); the API
// speaks real days and maps them onto the cycle on the way in and out.

/**
 * An entry (stored on its cycle day) as it shows on the real day `date`. Its
 * cooking moves along, so a leftover still points at the day before it.
 */
export function onDay<T extends Pick<MealPlanEntry, 'date' | 'leftoverOf'>>(
  entry: T,
  date: string,
): T {
  const offset = daysBetween(entry.date, date)
  return {
    ...entry,
    date,
    leftoverOf: entry.leftoverOf
      ? { ...entry.leftoverOf, date: addDays(entry.leftoverOf.date, offset) }
      : null,
  }
}

/**
 * Rows stored on cycle days, repeated onto every real day from `from` to `to`
 * (inclusive), in day order: a row shows once on each day that maps onto its
 * cycle day.
 */
export function repeatOnDays<T extends { date: string }>(
  rows: T[],
  from: string,
  to: string,
): Array<{ row: T; date: string }> {
  const byCycleDay = new Map<string, T[]>()
  for (const row of rows) {
    const list = byCycleDay.get(row.date) ?? []
    list.push(row)
    byCycleDay.set(row.date, list)
  }
  const out: Array<{ row: T; date: string }> = []
  for (let date = from; date <= to; date = addDays(date, 1)) {
    for (const row of byCycleDay.get(toCycleDate(date)) ?? []) out.push({ row, date })
  }
  return out
}

/** The distinct cycle days the real days from `from` to `to` (inclusive) show. */
export function cycleDatesIn(from: string, to: string): string[] {
  const dates = new Set<string>()
  for (let date = from; date <= to && dates.size < CYCLE_DAYS; date = addDays(date, 1))
    dates.add(toCycleDate(date))
  return [...dates]
}

function toMealPlanEntry(
  client: SupabaseClient,
  house: ActiveHouse,
  row: any,
  ctx: BatchContext,
): MealPlanEntry {
  const recipe = row.recipes
  const ing = row.ingredients
  const firstImage: string | undefined = recipe?.image_paths?.[0]
  const quantity = row.quantity === null || row.quantity === undefined ? null : Number(row.quantity)
  return {
    id: row.id,
    date: row.date,
    meal: row.meal,
    position: row.position,
    recipe: recipe
      ? {
          id: recipe.id,
          title: recipe.title,
          imageUrl: firstImage
            ? client.storage.from('recipe-images').getPublicUrl(firstImage).data.publicUrl
            : null,
          cookingTimeMinutes: recipe.cooking_time_minutes,
          reheatTimeMinutes: recipe.reheat_time_minutes ?? null,
          servings: recipe.servings ?? null,
        }
      : null,
    ingredient: ing
      ? {
          id: ing.id,
          name: ing.name,
          translations: cleanTranslations(ing.translations),
          icon: ing.icon ?? null,
          snackKind: ing.snack_kind ?? null,
          inStock: Number(ing.stock_quantity ?? 0) > 0,
        }
      : null,
    quantity,
    unit: row.unit ?? null,
    estimatedCost:
      ing && ing.price !== null && ing.price !== undefined
        ? convertibleCost(
            quantity,
            row.unit,
            Number(ing.price),
            Number(ing.price_quantity ?? 1),
            ing.price_unit,
          )
        : null,
    portions: rowPortions(house, row),
    leftoverOf: row.leftover_of ? (ctx.sources.get(row.leftover_of) ?? null) : null,
    batch: ctx.batches.get(row.id) ?? null,
  }
}

// --- Batches: cooking + leftovers ----------------------------------------------

/**
 * The entry where the dish of `id` is cooked: the entry itself, or the one it
 * is leftovers of. Null when there is no such entry in the house.
 */
export async function cookingEntryOf(
  client: SupabaseClient,
  houseId: string,
  id: string,
): Promise<{ id: string; recipe_id: string | null; date: string; meal: string } | null> {
  const { data, error } = await client
    .from('meal_plan_entries')
    .select('id, recipe_id, date, meal, leftover_of')
    .eq('id', id)
    .eq('house_id', houseId)
    .maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) return null
  if (!data.leftover_of) return data
  return cookingEntryOf(client, houseId, data.leftover_of)
}

/** A meal of a batch, placed in the plan. */
export interface BatchMeal {
  id: string
  date: string
  meal: string
  position?: number
}

/** A batch re-pointed at a new cooking: `cookId` is cooked, `leftoverIds` eat from it. */
export interface BatchHandover {
  cookId: string
  leftoverIds: string[]
}

/**
 * A batch is cooked on its earliest meal: when a leftover sits before the
 * cooking (moved or added there), it becomes the cooking and every other meal
 * of the batch is its leftovers. `meals` are the cooking `cookId` and its
 * leftovers; null when the cooking already comes first. The current cooking
 * wins ties (same slot), so nothing flips needlessly.
 */
export function moveCookingToEarliest(meals: BatchMeal[], cookId: string): BatchHandover | null {
  if (meals.length < 2) return null
  const first = [...meals].sort(
    (a, b) => compareSlots(a, b) || (a.id === cookId ? -1 : b.id === cookId ? 1 : 0),
  )[0]!
  if (first.id === cookId) return null
  return { cookId: first.id, leftoverIds: meals.map((m) => m.id).filter((id) => id !== first.id) }
}

/**
 * When the entries `deleting` go, the leftovers of a cooking among them that
 * stay keep their meals: the earliest of them becomes the cooking ("cook it on
 * Monday instead"), so no meal silently loses its dish.
 */
export function handOverLeftovers(
  deleting: readonly string[],
  leftovers: ReadonlyArray<BatchMeal & { leftover_of: string | null }>,
): BatchHandover[] {
  const gone = new Set(deleting)
  const byCooking = new Map<string, BatchMeal[]>()
  for (const meal of leftovers) {
    if (!meal.leftover_of || !gone.has(meal.leftover_of) || gone.has(meal.id)) continue
    const list = byCooking.get(meal.leftover_of) ?? []
    list.push(meal)
    byCooking.set(meal.leftover_of, list)
  }
  return [...byCooking.values()].map((meals) => {
    const [cook, ...rest] = [...meals].sort(compareSlots)
    return { cookId: cook!.id, leftoverIds: rest.map((m) => m.id) }
  })
}

/** Keep a batch cooked on its earliest meal (see `moveCookingToEarliest`). */
export async function normalizeBatch(
  client: SupabaseClient,
  houseId: string,
  cookId: string,
): Promise<void> {
  const { data, error } = await client
    .from('meal_plan_entries')
    .select('id, date, meal, position')
    .eq('house_id', houseId)
    .or(`id.eq.${cookId},leftover_of.eq.${cookId}`)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  const handover = moveCookingToEarliest(data ?? [], cookId)
  if (handover) await applyHandover(client, houseId, handover)
}

async function applyHandover(
  client: SupabaseClient,
  houseId: string,
  { cookId, leftoverIds }: BatchHandover,
) {
  const { error: cookErr } = await client
    .from('meal_plan_entries')
    .update({ leftover_of: null })
    .eq('id', cookId)
    .eq('house_id', houseId)
  if (cookErr) throw createError({ statusCode: 500, statusMessage: cookErr.message })
  if (!leftoverIds.length) return
  const { error } = await client
    .from('meal_plan_entries')
    .update({ leftover_of: cookId })
    .eq('house_id', houseId)
    .in('id', leftoverIds)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
}

/** Before the entries `ids` are deleted: see `handOverLeftovers`. */
export async function releaseLeftovers(
  client: SupabaseClient,
  houseId: string,
  ids: string[],
): Promise<void> {
  if (!ids.length) return
  const { data, error } = await client
    .from('meal_plan_entries')
    .select('id, date, meal, position, leftover_of')
    .eq('house_id', houseId)
    .in('leftover_of', ids)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  for (const handover of handOverLeftovers(ids, data ?? [])) {
    await applyHandover(client, houseId, handover)
  }
}

/**
 * The position that puts a new entry last in its meal slot. Positions only
 * need to be increasing within a slot, so gaps left by deletes are harmless.
 */
export async function nextPosition(
  client: SupabaseClient,
  houseId: string,
  date: string,
  meal: string,
): Promise<number> {
  const { data, error } = await client
    .from('meal_plan_entries')
    .select('position')
    .eq('house_id', houseId)
    .eq('date', date)
    .eq('meal', meal)
    .order('position', { ascending: false })
    .limit(1)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return data?.length ? data[0]!.position + 1 : 0
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** The Monday on or before a `YYYY-MM-DD` date: the meal-plan week it belongs to. */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((day + 6) % 7))
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

/**
 * Delete every entry of a house on the cycle days that the real days `from`
 * to `to` (inclusive) show, so two weeks or more clear the whole menu. Leftover
 * meals on other days of dishes cooked on these days stay (see
 * `releaseLeftovers`).
 */
export async function clearRange(
  client: SupabaseClient,
  houseId: string,
  from: string,
  to: string,
): Promise<void> {
  const dates = cycleDatesIn(from, to)
  const { data, error: readErr } = await client
    .from('meal_plan_entries')
    .select('id')
    .eq('house_id', houseId)
    .in('date', dates)
  if (readErr) throw createError({ statusCode: 500, statusMessage: readErr.message })
  await releaseLeftovers(
    client,
    houseId,
    (data ?? []).map((r) => r.id),
  )

  const { error } = await client
    .from('meal_plan_entries')
    .delete()
    .eq('house_id', houseId)
    .in('date', dates)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
}
