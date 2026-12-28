// Shared by the app and the server: the meal plan is one two-week menu that
// repeats forever. Its entries are stored on the days of a reference
// fortnight (`CYCLE_START`, a Monday, and the 13 days after it); every real day
// shows the cycle day a whole number of fortnights away. Weekdays line up, so
// week 1 always runs Monday → Sunday and weekday/weekend defaults still apply.

/** Week 1's Monday of the stored cycle. Keep in step with `0001_init.sql`. */
export const CYCLE_START = '2024-01-01'
export const CYCLE_DAYS = 14

const DAY_MS = 86_400_000
const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
const fromDayNumber = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10)

/** How far into the cycle (0–13) a `YYYY-MM-DD` day is. */
export function cycleDayOf(date: string): number {
  const n = (dayNumber(date) - dayNumber(CYCLE_START)) % CYCLE_DAYS
  return n < 0 ? n + CYCLE_DAYS : n
}

/** The stored cycle day that a real day shows. */
export function toCycleDate(date: string): string {
  return fromDayNumber(dayNumber(CYCLE_START) + cycleDayOf(date))
}

/** The first day (week 1's Monday) of the cycle that a day falls in. */
export function cycleStartOf(date: string): string {
  return fromDayNumber(dayNumber(date) - cycleDayOf(date))
}

/** The real day of a stored cycle day, in the cycle that holds `near`. */
export function fromCycleDate(cycleDate: string, near: string): string {
  return fromDayNumber(dayNumber(cycleStartOf(near)) + cycleDayOf(cycleDate))
}
