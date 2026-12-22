// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { afterEach, describe, expect, it, test, vi } from 'vitest'
import { transpose, type Direction, type IntervalId } from '../core/interval'
import { n } from '../core/testUtils'
import type { ExerciseQuestion } from '../exercises'
import {
  browserStorage,
  currentStreak,
  DEFAULT_SETTINGS,
  EMPTY_STATS,
  HISTORY_LIMIT,
  loadSettings,
  loadStats,
  localDateKey,
  medianTime,
  recordAnswer,
  recordDailySession,
  resetStats,
  saveSettings,
  saveStats,
  SETTINGS_KEY,
  STATS_KEY,
  tally,
  TIMES_LIMIT,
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
  let stats = recordAnswer(EMPTY_STATS, q('3m'), false, 1500)
  stats = recordAnswer(stats, q('3m'), true, 1500)
  stats = recordAnswer(stats, q('3m', 'desc'), false, 1500)
  stats = recordAnswer(stats, q('5J', 'asc', 'spelling'), true, 1500)
  expect(tally(stats)).toEqual({ attempts: 4, errors: 2 })
  expect(tally(stats, { interval: '3m' })).toEqual({ attempts: 3, errors: 2 })
  expect(tally(stats, { interval: '3m', direction: 'asc' })).toEqual({ attempts: 2, errors: 1 })
  expect(tally(stats, { exercise: 'spelling' })).toEqual({ attempts: 1, errors: 0 })
  expect(tally(stats, { direction: 'mixed' })).toEqual({ attempts: 4, errors: 2 })
  expect(EMPTY_STATS.tallies).toEqual({})
})

test('response times: bounded, per exercise, unknown ones left out', () => {
  let stats = EMPTY_STATS
  for (const ms of [9000, 1000, 2000.4, 3000]) stats = recordAnswer(stats, q('3m'), true, ms)
  stats = recordAnswer(stats, q('3m'), true, null)
  expect(tally(stats).attempts).toBe(5)
  expect(medianTime(stats, 'staff')).toBeNull()
  stats = recordAnswer(stats, q('3m'), false, 4000)
  expect(medianTime(stats, 'staff')).toBe(3000)
  stats = recordAnswer(stats, q('3m'), true, 2000)
  expect(medianTime(stats, 'staff')).toBe(2500)
  expect(medianTime(stats, 'spelling')).toBeNull()
  for (let i = 0; i < 100; i++) stats = recordAnswer(stats, q('3m'), true, 500)
  expect(stats.times.staff).toHaveLength(TIMES_LIMIT)
  expect(medianTime(stats, 'staff')).toBe(500)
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
  const stats = daily(recordAnswer(EMPTY_STATS, q('3m'), false, 1500), day(1))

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
    expect(loadStats(memoryStorage({ [STATS_KEY]: text }))).toEqual({
      ...stats,
      streak: null,
      times: {},
    })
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

describe('V1 data', () => {
  // Written by the V1 build, verbatim.
  const V1_STATS =
    '{"version":1,"tallies":{"staff/3m/asc":{"attempts":12,"errors":4},"spelling/8ve/desc":{"attempts":3,"errors":0},"fretboard/5J/asc":{"attempts":7,"errors":1}},"history":[{"date":"2026-12-20","score":11,"total":15},{"date":"2026-12-21","score":13,"total":15}],"streak":{"days":2,"lastDate":"2026-12-21"}}'
  const V1_SETTINGS = '{"level":"N2","direction":"mixed","notation":"anglo","sound":false,"volume":0.35,"version":1}'

  it('is kept in full, and stays after new answers', () => {
    const storage = memoryStorage({ [STATS_KEY]: V1_STATS, [SETTINGS_KEY]: V1_SETTINGS })
    const loaded = loadStats(storage)
    expect(loaded).toEqual({ ...JSON.parse(V1_STATS), times: {} })
    // The low notes are on unless turned off.
    expect({ ...loadSettings(storage), version: 1 }).toEqual({
      ...JSON.parse(V1_SETTINGS), lowNotes: true, droneVolume: 0.8, droneRegister: 'low', droneTimbre: 'cello',
    })
    const now = new Date(2026, 11, 22, 9)
    expect(currentStreak(loaded, now)).toBe(2)

    saveStats(storage, daily(recordAnswer(loaded, q('3m'), true, 1200), now))
    const saved = loadStats(storage)
    expect(tally(saved)).toEqual({ attempts: 23, errors: 5 })
    expect(saved.history).toHaveLength(3)
    expect(currentStreak(saved, now)).toBe(3)
    expect(saved.times).toEqual({ staff: [1200] })
  })

  it('drops only the invalid times', () => {
    const text = JSON.stringify({ ...JSON.parse(V1_STATS), times: { staff: [100, 'x', -1, null, 200], ear: 3 } })
    const { times, tallies } = loadStats(memoryStorage({ [STATS_KEY]: text }))
    expect(times).toEqual({ staff: [100, 200] })
    expect(Object.keys(tallies)).toHaveLength(3)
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
      lowNotes: false,
      droneVolume: 0.25,
      droneRegister: 'mid',
      droneTimbre: 'organ',
    }
    saveSettings(storage, settings)
    expect(loadSettings(storage)).toEqual(settings)
  })

  it('keeps the settings saved before the drone', () => {
    // Written by the version online before it, verbatim.
    const text = '{"level":"N2","direction":"desc","notation":"anglo","sound":true,"volume":0.45,"lowNotes":false,"version":1}'
    const { version: _, ...old } = JSON.parse(text)
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: text }))).toEqual({
      ...old, droneVolume: 0.8, droneRegister: 'low', droneTimbre: 'cello',
    })
  })

  it('keeps the settings saved before the choice of its sound', () => {
    const { droneTimbre: _, ...old } = { ...DEFAULT_SETTINGS, droneVolume: 0.4, droneRegister: 'mid' }
    const text = JSON.stringify({ ...old, version: 1 })
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: text }))).toEqual({ ...old, droneTimbre: 'cello' })
  })

  it('replaces only the invalid fields', () => {
    const text = JSON.stringify({
      version: 1,
      level: 'N9',
      direction: 'desc',
      notation: 1,
      sound: 'no',
      volume: 4,
      droneVolume: '1',
      droneRegister: 'high',
      droneTimbre: 'flute',
    })
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: text }))).toEqual({
      ...DEFAULT_SETTINGS,
      direction: 'desc',
    })
  })
})
