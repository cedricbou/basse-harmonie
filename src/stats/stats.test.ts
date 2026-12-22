import { afterEach, describe, expect, it, test, vi } from 'vitest'
import { transpose, type Direction, type IntervalId } from '../core/interval'
import { n } from '../core/testUtils'
import type { ExerciseQuestion } from '../exercises'
import {
  browserStorage,
  currentStreak,
  DEFAULT_SETTINGS,
  deriveWeights,
  EMPTY_STATS,
  HISTORY_LIMIT,
  loadSettings,
  loadStats,
  localDateKey,
  MAX_WEIGHT,
  recordAnswer,
  recordDailySession,
  resetStats,
  saveSettings,
  saveStats,
  SETTINGS_KEY,
  STATS_KEY,
  tally,
  type KeyValueStorage,
  type Settings,
  type Stats,
} from '.'

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}
const fail = () => {
  throw new Error('denied')
}
const throwing: KeyValueStorage = { getItem: fail, setItem: fail, removeItem: fail }

function q(
  interval: IntervalId,
  direction: Direction = 'asc',
  exercise: 'spelling' | 'staff' = 'staff',
): ExerciseQuestion {
  const start = n('C2')
  const target = transpose(start, interval, direction)!
  return { id: 'q', exercise, question: { start, interval, direction, target } }
}
const day = (d: number, hour = 12) => new Date(2025, 2, d, hour)
const daily = (stats: Stats, date: Date) => recordDailySession(stats, { score: 10, total: 15 }, date)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('tallies by interval, direction and exercise', () => {
  let stats = recordAnswer(EMPTY_STATS, q('3m'), false)
  stats = recordAnswer(stats, q('3m'), true)
  stats = recordAnswer(stats, q('3m', 'desc'), false)
  stats = recordAnswer(stats, q('5J', 'asc', 'spelling'), true)
  expect(tally(stats)).toEqual({ attempts: 4, errors: 2 })
  expect(tally(stats, { interval: '3m' })).toEqual({ attempts: 3, errors: 2 })
  expect(tally(stats, { interval: '3m', direction: 'asc' })).toEqual({ attempts: 2, errors: 1 })
  expect(tally(stats, { exercise: 'spelling' })).toEqual({ attempts: 1, errors: 0 })
  expect(tally(stats, { direction: 'mixed' })).toEqual({ attempts: 4, errors: 2 })
  expect(EMPTY_STATS.tallies).toEqual({})
})

test('weights: 1 by default, moderate, capped', () => {
  expect(new Set(Object.values(deriveWeights(EMPTY_STATS)))).toEqual(new Set([1]))
  let stats = recordAnswer(EMPTY_STATS, q('3m'), false)
  expect(deriveWeights(stats)['3m']).toBe(1.5)
  expect(deriveWeights(stats, { direction: 'desc' })['3m']).toBe(1)
  for (let i = 0; i < 1000; i++) stats = recordAnswer(stats, q('3m'), false)
  expect(deriveWeights(stats)['3m']).toBeGreaterThan(2.9)
  expect(deriveWeights(stats)['3m']).toBeLessThanOrEqual(MAX_WEIGHT)
  expect(deriveWeights(stats)['5J']).toBe(1)
})

describe('streak', () => {
  it('grows once a day and lapses after a missed day', () => {
    expect(currentStreak(EMPTY_STATS, day(1))).toBe(0)
    let stats = daily(EMPTY_STATS, day(1))
    stats = daily(stats, day(1, 23))
    expect(currentStreak(stats, day(1))).toBe(1)
    stats = daily(stats, day(2, 0))
    expect(currentStreak(stats, day(3))).toBe(2)
    expect(currentStreak(stats, day(4))).toBe(0)
    expect(currentStreak(daily(stats, day(4)), day(4))).toBe(1)
    expect(stats.history).toHaveLength(3)
  })

  it('crosses months, years and clock changes', () => {
    vi.stubEnv('TZ', 'Europe/Paris')
    let stats = EMPTY_STATS
    // 100 days over New Year and the spring clock change.
    for (let i = 0; i < 100; i++) stats = daily(stats, new Date(2024, 11, 25 + i, 23, 30))
    expect(stats.streak).toEqual({ days: 100, lastDate: '2025-04-03' })
    expect(stats.history).toHaveLength(HISTORY_LIMIT)
  })

  it('uses the local day, not the UTC one', () => {
    vi.stubEnv('TZ', 'Europe/Paris')
    const date = new Date(2025, 6, 1, 0, 30)
    expect(date.toISOString().slice(0, 10)).toBe('2025-06-30')
    expect(localDateKey(date)).toBe('2025-07-01')
  })
})

describe('stats persistence', () => {
  const stats = daily(recordAnswer(EMPTY_STATS, q('3m'), false), day(1))

  it('round-trips and resets, keeping settings', () => {
    const storage = memoryStorage()
    expect(saveStats(storage, stats)).toBe(true)
    saveSettings(storage, { ...DEFAULT_SETTINGS, level: 'N2' })
    expect(loadStats(storage)).toEqual(stats)
    expect(resetStats(storage)).toEqual(EMPTY_STATS)
    expect(loadStats(storage)).toEqual(EMPTY_STATS)
    expect(loadSettings(storage).level).toBe('N2')
  })

  it.each(['', '{', 'null', '[]', '3', '{}', '{"version":99}'])('survives %j', (text) => {
    expect(loadStats(memoryStorage({ [STATS_KEY]: text }))).toEqual(EMPTY_STATS)
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: text }))).toEqual(DEFAULT_SETTINGS)
  })

  it('drops only the invalid parts', () => {
    const text = JSON.stringify({
      version: 1,
      tallies: {
        ...stats.tallies,
        'staff/3M/asc': { attempts: 1, errors: 2 },
        'staff/5J/asc': { attempts: '4', errors: 0 },
        'staff/8ve/asc': null,
        'unknown/3m/asc': { attempts: 1, errors: 0 },
      },
      history: [...stats.history, null, { date: '2025-02-30', score: 1, total: 15 }],
      streak: { days: 'x', lastDate: '2025-03-01' },
    })
    expect(loadStats(memoryStorage({ [STATS_KEY]: text }))).toEqual({ ...stats, streak: null })
  })

  it.each([null, throwing])('works without storage', (storage) => {
    expect(loadStats(storage)).toEqual(EMPTY_STATS)
    expect(saveStats(storage, stats)).toBe(false)
    expect(resetStats(storage)).toEqual(EMPTY_STATS)
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS)
    expect(saveSettings(storage, DEFAULT_SETTINGS)).toBe(false)
  })

  it('browserStorage is null when access throws', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(browserStorage()).toBeNull()
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: fail })
    expect(browserStorage()).toBeNull()
    Object.defineProperty(globalThis, 'localStorage', original)
  })
})

describe('settings', () => {
  it('has the expected defaults', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ level: 'N1', direction: 'asc', notation: 'solfege' })
  })

  it('round-trips', () => {
    const storage = memoryStorage()
    const settings: Settings = {
      level: 'N3',
      direction: 'mixed',
      notation: 'anglo',
      sound: false,
      volume: 0,
    }
    saveSettings(storage, settings)
    expect(loadSettings(storage)).toEqual(settings)
  })

  it('replaces only the invalid fields', () => {
    const text = JSON.stringify({
      version: 1,
      level: 'N9',
      direction: 'desc',
      notation: 1,
      sound: 'no',
      volume: 4,
    })
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: text }))).toEqual({
      ...DEFAULT_SETTINGS,
      direction: 'desc',
    })
  })
})
