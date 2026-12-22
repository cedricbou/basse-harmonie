// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/** Local calendar day, YYYY-MM-DD. Not toISOString, which would give the UTC day. */
export function localDateKey(date: Date): string {
  const pad = (value: number, length: number) => String(value).padStart(length, '0')
  return [
    pad(date.getFullYear(), 4),
    pad(date.getMonth() + 1, 2),
    pad(date.getDate(), 2),
  ].join('-')
}

/** Day number of a key, or null if it is not a real date. Immune to DST. */
function dayNumber(key: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!match) return null
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number]
  const utc = new Date(Date.UTC(year, month - 1, day))
  return utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
    ? utc.getTime() / 86_400_000
    : null
}

/** Local calendar day as a number: consecutive days differ by exactly 1. */
export function localDay(date: Date): number {
  return dayNumber(localDateKey(date))!
}

/** Inverse of `localDay`: back to YYYY-MM-DD. */
export function dayToKey(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10)
}

export function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && dayNumber(value) !== null
}

/** Whole days from one valid key to another. */
export function daysBetween(from: string, to: string): number {
  return dayNumber(to)! - dayNumber(from)!
}
