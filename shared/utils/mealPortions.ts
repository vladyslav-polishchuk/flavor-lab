// Shared by the app and the server: who eats which meal, and how meal-plan
// slots are ordered in time (for cooking vs. leftovers).

/** Meals with their own "how many people" default; Snack & treat follows dinner. */
export const PORTION_MEALS = ['breakfast', 'lunch', 'dinner'] as const
export type PortionMeal = (typeof PORTION_MEALS)[number]

/** How many people usually eat each meal, Mon–Fri and at the weekend. */
export interface MealPortions {
  weekday: Record<PortionMeal, number>
  weekend: Record<PortionMeal, number>
}

export const MAX_PORTIONS = 50

export const DEFAULT_MEAL_PORTIONS: MealPortions = {
  weekday: { breakfast: 2, lunch: 2, dinner: 2 },
  weekend: { breakfast: 2, lunch: 2, dinner: 2 },
}

/** A stored `houses.meal_portions` value with anything missing or invalid set to the default. */
export function normalizeMealPortions(raw: unknown): MealPortions {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>
  const part = (key: 'weekday' | 'weekend') =>
    Object.fromEntries(
      PORTION_MEALS.map((meal) => {
        const n = Number(src[key]?.[meal])
        const ok = Number.isInteger(n) && n >= 1 && n <= MAX_PORTIONS
        return [meal, ok ? n : DEFAULT_MEAL_PORTIONS[key][meal]]
      }),
    ) as Record<PortionMeal, number>
  return { weekday: part('weekday'), weekend: part('weekend') }
}

/** Saturday or Sunday, for a `YYYY-MM-DD` day. */
export function isWeekend(date: string): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return day === 0 || day === 6
}

/** How many people a new entry in this slot is for, by the house defaults. */
export function defaultPortions(portions: MealPortions, date: string, meal: string): number {
  const key: PortionMeal = meal === 'breakfast' || meal === 'lunch' ? meal : 'dinner'
  return portions[isWeekend(date) ? 'weekend' : 'weekday'][key]
}

/** Order of the meals within a day. */
export const MEAL_ORDER: Record<string, number> = { breakfast: 0, lunch: 1, dinner: 2, snack: 3 }

/** Chronological order of two meal-plan slots (then their order within the slot). */
export function compareSlots(
  a: { date: string; meal: string; position?: number },
  b: { date: string; meal: string; position?: number },
): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  const m = (MEAL_ORDER[a.meal] ?? 9) - (MEAL_ORDER[b.meal] ?? 9)
  if (m !== 0) return m
  return (a.position ?? 0) - (b.position ?? 0)
}

/** How many days after cooking a batch is offered as leftovers. */
export const LEFTOVER_DAYS = 4
