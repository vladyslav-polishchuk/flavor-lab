import type { SupabaseClient } from '@supabase/supabase-js'

/** Columns (with the joined recipe) every meal-plan route returns. */
export const MEAL_PLAN_SELECT =
  'id, date, meal, position, note, recipe_id, recipes(id, title, image_paths, cooking_time_minutes)'

export interface MealPlanEntry {
  id: string
  date: string
  meal: 'breakfast' | 'lunch' | 'dinner' | 'snack'
  position: number
  note: string | null
  recipe: {
    id: string
    title: string
    imageUrl: string | null
    cookingTimeMinutes: number | null
  } | null
}

/** Flatten a `MEAL_PLAN_SELECT` row into the shape the client expects. */
export function toMealPlanEntry(client: SupabaseClient, row: any): MealPlanEntry {
  const recipe = row.recipes
  const firstImage: string | undefined = recipe?.image_paths?.[0]
  return {
    id: row.id,
    date: row.date,
    meal: row.meal,
    position: row.position,
    note: row.note,
    recipe: recipe
      ? {
          id: recipe.id,
          title: recipe.title,
          imageUrl: firstImage
            ? client.storage.from('recipe-images').getPublicUrl(firstImage).data.publicUrl
            : null,
          cookingTimeMinutes: recipe.cooking_time_minutes,
        }
      : null,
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

/** Shift a `YYYY-MM-DD` date by whole days (calendar math, no time zones). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}
