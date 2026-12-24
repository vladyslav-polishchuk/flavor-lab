import type { SupabaseClient } from '@supabase/supabase-js'
import { convertibleCost } from './units'

/** Columns (with the joined recipe or product) every meal-plan route returns. */
export const MEAL_PLAN_SELECT =
  'id, date, meal, position, recipe_id, ingredient_id, quantity, unit, ' +
  'recipes(id, title, image_paths, cooking_time_minutes), ' +
  'ingredients(id, name, icon, snack_kind, stock_quantity, price, price_quantity, price_unit)'

export interface MealPlanEntry {
  id: string
  date: string
  meal: 'breakfast' | 'lunch' | 'dinner' | 'snack'
  position: number
  recipe: {
    id: string
    title: string
    imageUrl: string | null
    cookingTimeMinutes: number | null
  } | null
  /** A single product (e.g. a snack): which ingredient and how much of it. */
  ingredient: {
    id: string
    name: string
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
}

/** Flatten a `MEAL_PLAN_SELECT` row into the shape the client expects. */
export function toMealPlanEntry(client: SupabaseClient, row: any): MealPlanEntry {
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
        }
      : null,
    ingredient: ing
      ? {
          id: ing.id,
          name: ing.name,
          icon: ing.icon ?? null,
          snackKind: ing.snack_kind ?? null,
          inStock: Number(ing.stock_quantity ?? 0) > 0,
        }
      : null,
    quantity,
    unit: row.unit ?? null,
    estimatedCost:
      ing && ing.price !== null && ing.price !== undefined
        ? convertibleCost(quantity, row.unit, Number(ing.price), Number(ing.price_quantity ?? 1), ing.price_unit)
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

/** The Monday on or before a `YYYY-MM-DD` date: the meal-plan week it belongs to. */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((day + 6) % 7))
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}
