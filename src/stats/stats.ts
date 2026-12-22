import type { IntervalWeights } from '../core/generator'
import { INTERVALS, type Direction, type IntervalId } from '../core/interval'
import { directionsFor, type DirectionSetting } from '../core/levels'
import { EXERCISES, type ExerciseId, type ExerciseQuestion } from '../exercises'
import { daysBetween, isDateKey, localDateKey } from './dates'
import { asObject, readObject, writeObject, type KeyValueStorage } from './storage'

export const STATS_KEY = 'basse-harmonie:stats'
export const STATS_VERSION = 1
/** Older daily sessions are dropped; the streak does not depend on them. */
export const HISTORY_LIMIT = 60
export const MAX_WEIGHT = 3

export interface Tally {
  readonly attempts: number
  readonly errors: number
}

export type TallyKey = `${ExerciseId}/${IntervalId}/${Direction}`

export interface DailyRecord {
  /** Local day, YYYY-MM-DD. */
  readonly date: string
  readonly score: number
  readonly total: number
}

export interface Stats {
  readonly version: typeof STATS_VERSION
  readonly tallies: Readonly<Partial<Record<TallyKey, Tally>>>
  /** Oldest first. Several sessions may share a day. */
  readonly history: readonly DailyRecord[]
  /** Use `currentStreak` to read it: this one may have lapsed since. */
  readonly streak: { readonly days: number; readonly lastDate: string } | null
}

export interface TallyFilter {
  readonly exercise?: ExerciseId
  readonly interval?: IntervalId
  readonly direction?: DirectionSetting
}

export const EMPTY_STATS: Stats = {
  version: STATS_VERSION,
  tallies: {},
  history: [],
  streak: null,
}

const DIRECTIONS = directionsFor('mixed')
const ZERO: Tally = { attempts: 0, errors: 0 }

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0
}

function parseTallies(value: unknown): Stats['tallies'] {
  const raw = asObject(value) ?? {}
  const tallies: Partial<Record<TallyKey, Tally>> = {}
  for (const { id: exercise } of EXERCISES) {
    for (const { id: interval } of INTERVALS) {
      for (const direction of DIRECTIONS) {
        const key: TallyKey = `${exercise}/${interval}/${direction}`
        const { attempts, errors } = asObject(raw[key]) ?? {}
        if (isCount(attempts) && isCount(errors) && errors <= attempts) {
          tallies[key] = { attempts, errors }
        }
      }
    }
  }
  return tallies
}

function parseHistory(value: unknown): DailyRecord[] {
  if (!Array.isArray(value)) return []
  return value
    .flatMap((item): DailyRecord[] => {
      const { date, score, total } = asObject(item) ?? {}
      return isDateKey(date) && isCount(score) && isCount(total) && score <= total
        ? [{ date, score, total }]
        : []
    })
    .slice(-HISTORY_LIMIT)
}

function parseStreak(value: unknown): Stats['streak'] {
  const { days, lastDate } = asObject(value) ?? {}
  return isCount(days) && days > 0 && isDateKey(lastDate) ? { days, lastDate } : null
}

/** Never throws. Invalid parts are dropped, the rest is kept. */
export function loadStats(storage: KeyValueStorage | null): Stats {
  const raw = readObject(storage, STATS_KEY)
  // Migrations from older versions go here.
  if (raw?.version !== STATS_VERSION) return EMPTY_STATS
  return {
    version: STATS_VERSION,
    tallies: parseTallies(raw.tallies),
    history: parseHistory(raw.history),
    streak: parseStreak(raw.streak),
  }
}

/** Never throws. Returns false if nothing was saved. */
export function saveStats(storage: KeyValueStorage | null, stats: Stats): boolean {
  return writeObject(storage, STATS_KEY, stats)
}

/** Erases stats, history and streak, not settings. */
export function resetStats(storage: KeyValueStorage | null): Stats {
  try {
    storage?.removeItem(STATS_KEY)
  } catch {
    // Nothing more can be done; the caller still gets empty stats.
  }
  return EMPTY_STATS
}

/** Call once per answer, daily or free. */
export function recordAnswer(stats: Stats, question: ExerciseQuestion, correct: boolean): Stats {
  const { interval, direction } = question.question
  const key: TallyKey = `${question.exercise}/${interval}/${direction}`
  const { attempts, errors } = stats.tallies[key] ?? ZERO
  return {
    ...stats,
    tallies: {
      ...stats.tallies,
      [key]: { attempts: attempts + 1, errors: errors + (correct ? 0 : 1) },
    },
  }
}

/** Call once per completed daily session. `now` is read in local time. */
export function recordDailySession(
  stats: Stats,
  { score, total }: { readonly score: number; readonly total: number },
  now: Date,
): Stats {
  const date = localDateKey(now)
  return {
    ...stats,
    history: [...stats.history, { date, score, total }].slice(-HISTORY_LIMIT),
    streak: extendStreak(stats.streak, date),
  }
}

function extendStreak(streak: Stats['streak'], date: string): Stats['streak'] {
  if (!streak) return { days: 1, lastDate: date }
  const gap = daysBetween(streak.lastDate, date)
  if (gap === 1) return { days: streak.days + 1, lastDate: date }
  // -1: the local day can go back by one when travelling west.
  if (gap === 0 || gap === -1) return streak
  return { days: 1, lastDate: date }
}

/** Consecutive days with a daily session; still alive if the last was yesterday. */
export function currentStreak({ streak }: Stats, now: Date): number {
  if (!streak) return 0
  return Math.abs(daysBetween(streak.lastDate, localDateKey(now))) <= 1 ? streak.days : 0
}

/** Total over everything matching the filter. */
export function tally(stats: Stats, filter: TallyFilter = {}): Tally {
  let attempts = 0
  let errors = 0
  for (const [key, value] of Object.entries(stats.tallies)) {
    const [exercise, interval, direction] = key.split('/')
    if (filter.exercise && filter.exercise !== exercise) continue
    if (filter.interval && filter.interval !== interval) continue
    if (filter.direction && filter.direction !== 'mixed' && filter.direction !== direction) continue
    attempts += value.attempts
    errors += value.errors
  }
  return { attempts, errors }
}

/**
 * Weights from 1 (never missed or never seen) up to MAX_WEIGHT. The error rate
 * is damped by 3 virtual successes, so one early mistake weighs only 1.5.
 */
export function deriveWeights(
  stats: Stats,
  filter: Omit<TallyFilter, 'interval'> = {},
): IntervalWeights {
  return Object.fromEntries(
    INTERVALS.map(({ id }) => {
      const { attempts, errors } = tally(stats, { ...filter, interval: id })
      return [id, 1 + (MAX_WEIGHT - 1) * (errors / (attempts + 3))]
    }),
  )
}
