// Calendar-day helpers for the meal plan. Days travel as `YYYY-MM-DD` strings
// (matching the Postgres `date` column) and are interpreted in the browser's
// local time zone, so "today" is the user's today.

/** Local `YYYY-MM-DD` for a Date. */
export function toIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Parse `YYYY-MM-DD` to local midnight, or null if it isn't a real day. */
export function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return toIsoDate(d) === value ? d : null
}

/** Shift a `YYYY-MM-DD` day by whole days. */
export function addDaysIso(value: string, days: number): string {
  const d = parseIsoDate(value)!
  d.setDate(d.getDate() + days)
  return toIsoDate(d)
}

/** The Monday on or before the given day. */
export function mondayOf(d: Date): string {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  copy.setDate(copy.getDate() - ((copy.getDay() + 6) % 7))
  return toIsoDate(copy)
}
