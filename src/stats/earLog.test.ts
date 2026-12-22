// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import type { Direction, IntervalId } from '../core/interval'
import {
  addEarAnswer,
  compareRates,
  compareWithin,
  confusedPairs,
  CURRENT_SOUND,
  directionScore,
  EAR_LOG_KEY,
  EAR_LOG_LIMIT,
  fullChoice,
  intervalScores,
  loadEarLog,
  pValue,
  registerFinding,
  registerScores,
  resetEarLog,
  saveEarLog,
  soundChanged,
  type EarAnswer,
  type EarSource,
  type KeyValueStorage,
} from '.'

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

const LOWER = { low: 28, mid: 36, high: 43 }

/** `total` answers, `right` of them right, the others mistaken for `wrong`. */
function answers(
  register: keyof typeof LOWER,
  right: number,
  total: number,
  { asked = '5J' as IntervalId, wrong = '8ve' as IntervalId, source = 'daily' as EarSource, lowNotes = true, ms = 2000, direction = 'asc' as Direction, sound = CURRENT_SOUND } = {},
): EarAnswer[] {
  return Array.from({ length: total }, (_, i) => ({
    day: 20_000,
    asked,
    chosen: i < right ? asked : wrong,
    direction,
    lower: LOWER[register],
    ms,
    source,
    lowNotes,
    sound,
  }))
}

describe('comparisons, against values worked out by hand', () => {
  it('p-values', () => {
    expect(pValue(0)).toBeCloseTo(1, 6)
    expect(pValue(1.959964)).toBeCloseTo(0.05, 5)
    expect(pValue(-2.575829)).toBeCloseTo(0.01, 5)
    expect(pValue(3.290527)).toBeCloseTo(0.001, 6)
  })

  it('two proportions', () => {
    // Pooled 44/60, standard error 0.11418, difference 0.26667.
    const some = compareRates({ right: 26, total: 30 }, { right: 18, total: 30 })
    expect(some.z).toBeCloseTo(2.3355, 3)
    expect(some.p).toBeCloseTo(0.0195, 3)
    // Pooled 0.725, standard error 0.063147, difference -0.25.
    const more = compareRates({ right: 60, total: 100 }, { right: 85, total: 100 })
    expect(more.z).toBeCloseTo(-3.959, 3)
    expect(more.p).toBeLessThan(0.0001)
  })

  it('says nothing without data or variation', () => {
    const nothing = { z: 0, p: 1 }
    expect(compareRates({ right: 0, total: 0 }, { right: 3, total: 4 })).toEqual(nothing)
    expect(compareRates({ right: 5, total: 5 }, { right: 9, total: 9 })).toEqual(nothing)
    expect(compareWithin([])).toEqual(nothing)
    expect(compareWithin([[{ right: 1, total: 1 }, { right: 0, total: 0 }]])).toEqual(nothing)
  })

  it('within strata: a single one gives the same test, times sqrt(1 - 1/n)', () => {
    const { z } = compareWithin([[{ right: 26, total: 30 }, { right: 18, total: 30 }]])
    expect(z).toBeCloseTo(2.3355 * Math.sqrt(59 / 60), 3)
  })

  it('within strata: sees through an uneven mix of easy and hard intervals', () => {
    // Both sides: 90 % on the easy interval, 50 % on the hard one.
    expect(compareRates({ right: 34, total: 60 }, { right: 50, total: 60 }).z).toBeCloseTo(-3.187, 3)
    const { z } = compareWithin([
      [{ right: 9, total: 10 }, { right: 45, total: 50 }],
      [{ right: 25, total: 50 }, { right: 5, total: 10 }],
    ])
    expect(z).toBeCloseTo(0, 9)
  })
})

describe('registerFinding', () => {
  it('asks for 30 answers in each register, and counts what is missing', () => {
    expect(registerFinding([], true)).toEqual({
      kind: 'tooFew',
      missing: [{ id: 'low', count: 30 }, { id: 'mid', count: 30 }, { id: 'high', count: 30 }],
    })
    // As striking as it may look.
    const log = [...answers('low', 0, 29), ...answers('mid', 40, 40), ...answers('high', 30, 30)]
    expect(registerFinding(log, true)).toEqual({ kind: 'tooFew', missing: [{ id: 'low', count: 1 }] })
  })

  it('does not take a small difference for a clear one', () => {
    const log = [...answers('low', 18, 30), ...answers('mid', 26, 30), ...answers('high', 22, 30)]
    expect(registerFinding(log, true)).toEqual({ kind: 'noClearGap' })
    // Significant, but too small to matter.
    const huge = [...answers('low', 2760, 3000), ...answers('mid', 2910, 3000), ...answers('high', 2850, 3000)]
    expect(registerFinding(huge, true)).toEqual({ kind: 'noClearGap' })
  })

  it('names the harder register, with its numbers', () => {
    const log = [...answers('low', 36, 60), ...answers('mid', 54, 60), ...answers('high', 45, 60)]
    expect(registerFinding(log, true)).toEqual({
      kind: 'clearGap',
      harder: { id: 'low', right: 36, total: 60, median: 2000 },
      easier: [{ id: 'mid', right: 54, total: 60, median: 2000 }],
    })
    const both = [...answers('low', 30, 60), ...answers('mid', 50, 60), ...answers('high', 55, 60)]
    expect(registerFinding(both, true)).toMatchObject({ harder: { id: 'low' }, easier: [{ id: 'high' }, { id: 'mid' }] })
    // Not only the low one.
    const high = [...answers('low', 55, 60), ...answers('mid', 54, 60), ...answers('high', 30, 60)]
    expect(registerFinding(high, true)).toMatchObject({ harder: { id: 'high' } })
  })

  it('blames the intervals when they explain the difference', () => {
    const log = [
      ...answers('low', 25, 50, { asked: '7m' }),
      ...answers('low', 9, 10),
      ...answers('mid', 5, 10, { asked: '7m' }),
      ...answers('mid', 45, 50),
      ...answers('high', 20, 30),
    ]
    expect(compareRates({ right: 50, total: 60 }, { right: 34, total: 60 }).p).toBeLessThan(0.002)
    expect(registerFinding(log, true)).toEqual({ kind: 'noClearGap' })
  })

  it('leaves out lessons, focused practice and answers given without the low notes', () => {
    const fair = [...answers('low', 25, 30), ...answers('mid', 25, 30), ...answers('high', 25, 30)]
    const unfair = (['lesson', 'pair', 'register'] as const).flatMap((source) => answers('low', 0, 100, { source }))
    const before = answers('mid', 100, 100, { lowNotes: false })
    const log = [...before, ...unfair, ...fair]
    expect(registerScores(log, true).map(({ total }) => total)).toEqual([30, 30, 30])
    expect(registerFinding(log, true)).toEqual({ kind: 'noClearGap' })
    // Low notes off: two registers, which all those answers drew evenly.
    expect(registerScores(log, false).map(({ id, total }) => [id, total])).toEqual([['mid', 130], ['high', 30]])
  })
})

describe('answers given with the first sound', () => {
  /** Written by the version online on 2026-12-22, while a script answered: 7 free questions, then a quiz. */
  const V1_LOG =
    '{"version":1,"answers":[[20809,"5J","5J","desc",35,1418,"free",1],[20809,"7m","3m","asc",30,0,"free",1],[20809,"8ve","8ve","desc",28,0,"free",1],[20809,"7m","7m","desc",27,0,"free",1],[20809,"4J","3m","desc",48,0,"free",1],' +
    '[20809,"3M","3M","asc",37,0,"free",1],[20809,"5J","5J","desc",30,0,"free",1],[20809,"5J","5J","asc",35,0,"lesson",0],[20809,"5J","5J","asc",40,0,"lesson",0],[20809,"8ve","8ve","asc",38,0,"lesson",0],[20809,"8ve","8ve","asc",35,0,"lesson",0],' +
    '[20809,"5J","8ve","asc",37,0,"lesson",0],[20809,"8ve","8ve","asc",39,0,"lesson",0],[20809,"5J","5J","asc",34,0,"lesson",0],[20809,"8ve","8ve","asc",37,0,"lesson",0],[20809,"8ve","8ve","asc",39,0,"lesson",0],[20809,"8ve","8ve","asc",34,0,"lesson",0]]}'

  it('are all kept, and saved as they were', () => {
    const storage = memoryStorage({ [EAR_LOG_KEY]: V1_LOG })
    const log = loadEarLog(storage)
    expect(log).toHaveLength(17)
    expect(log.every(({ sound }) => sound === 1)).toBe(true)
    saveEarLog(storage, log)
    expect(storage.getItem(EAR_LOG_KEY)).toBe(V1_LOG)
  })

  it('count everywhere but in the comparison of registers', () => {
    const log = loadEarLog(memoryStorage({ [EAR_LOG_KEY]: V1_LOG }))
    expect(registerScores(log, true).map(({ total }) => total)).toEqual([0, 0, 0])
    expect(intervalScores(fullChoice(log)).reduce((sum, { total }) => sum + total, 0)).toBe(7)
    expect(directionScore(fullChoice(log), 'desc')).toMatchObject({ right: 4, total: 5 })
    const mixed = [...log, ...answers('low', 25, 30), ...answers('mid', 25, 30), ...answers('high', 25, 30)]
    expect(registerScores(mixed, true).map(({ total }) => total)).toEqual([30, 30, 30])
  })

  it('cannot make a register harder', () => {
    const old = [...answers('low', 0, 60, { sound: 1 }), ...answers('mid', 60, 60, { sound: 1 })]
    const log = [...old, ...answers('low', 25, 30), ...answers('mid', 25, 30), ...answers('high', 25, 30)]
    expect(registerFinding(log, true)).toEqual({ kind: 'noClearGap' })
  })

  it('are mentioned only when the comparison leaves them out', () => {
    expect(soundChanged(loadEarLog(memoryStorage({ [EAR_LOG_KEY]: V1_LOG })), true)).toBe(true)
    expect(soundChanged([...answers('low', 1, 1), ...answers('mid', 1, 1, { source: 'lesson', sound: 1 })], true)).toBe(false)
  })

  it('new rows only add a ninth value, which older versions ignore', () => {
    const storage = memoryStorage({ [EAR_LOG_KEY]: V1_LOG })
    saveEarLog(storage, addEarAnswer(loadEarLog(storage), answers('low', 1, 1)[0]!))
    const { version, answers: rows } = JSON.parse(storage.getItem(EAR_LOG_KEY)!)
    expect(version).toBe(1)
    expect(rows.slice(0, -1)).toEqual(JSON.parse(V1_LOG).answers)
    expect(rows.at(-1)).toEqual([20_000, '5J', '5J', 'asc', 28, 2000, 'daily', 1, CURRENT_SOUND])
  })
})

test('intervals: best to worst, those rarely asked last', () => {
  const log = [
    ...answers('mid', 2, 8, { asked: '3m' }),
    ...answers('mid', 7, 8, { asked: '7M' }),
    ...answers('mid', 4, 4, { asked: '2m' }),
    ...answers('mid', 5, 8),
  ]
  expect(intervalScores(log).map(({ id }) => id)).toEqual(['7M', '5J', '3m', '2m'])
})

test('confusions: habits only, both ways round together', () => {
  const log = [
    ...answers('mid', 14, 20, { asked: '7m', wrong: '7M' }),
    ...answers('mid', 11, 15, { asked: '7M', wrong: '7m' }),
    ...answers('mid', 0, 2, { asked: '2m', wrong: '2M' }),
    ...answers('mid', 37, 40, { asked: '3m', wrong: '3M' }),
    ...answers('low', 1, 8, { asked: '5J', wrong: '4A' }),
  ]
  expect(confusedPairs(log)).toEqual([
    [
      { asked: '7m', chosen: '7M', count: 6, total: 20 },
      { asked: '7M', chosen: '7m', count: 4, total: 15 },
    ],
    [{ asked: '5J', chosen: '4A', count: 7, total: 8 }],
  ])
})

test('directions, and answers with every choice', () => {
  const log = [
    ...answers('mid', 3, 4, { direction: 'desc' }),
    ...answers('mid', 4, 4),
    ...answers('mid', 4, 4, { source: 'pair' }),
    ...answers('low', 4, 5, { source: 'register' }),
    ...answers('low', 4, 5, { source: 'lesson' }),
  ]
  expect(directionScore(log, 'desc')).toMatchObject({ right: 3, total: 4 })
  expect(fullChoice(log)).toHaveLength(13)
})

describe('log', () => {
  const answer: EarAnswer = {
    day: 20_809, asked: '4A', chosen: '5J', direction: 'desc', lower: 30, ms: 1234, source: 'free', lowNotes: true, sound: CURRENT_SOUND,
  }

  it('is bounded, rounded and compact', () => {
    const storage = memoryStorage()
    let log = loadEarLog(storage)
    expect(log).toEqual([])
    for (let i = 0; i < EAR_LOG_LIMIT + 5; i++) log = addEarAnswer(log, { ...answer, day: i, ms: 1234.4 })
    expect(log).toHaveLength(EAR_LOG_LIMIT)
    expect(log[0]).toEqual({ ...answer, day: 5 })
    expect(saveEarLog(storage, log)).toBe(true)
    expect(loadEarLog(storage)).toEqual(log)
    expect(storage.getItem(EAR_LOG_KEY)!.length).toBeLessThan(60_000)
    expect(resetEarLog(storage)).toEqual([])
    expect(loadEarLog(storage)).toEqual([])
  })

  it.each(['', '{', 'null', '[]', '{"version":1}', '{"version":2,"answers":[]}', '{"version":1,"answers":{}}'])('survives %j', (text) => {
    expect(loadEarLog(memoryStorage({ [EAR_LOG_KEY]: text }))).toEqual([])
  })

  it('drops only the invalid answers', () => {
    const good = [20_809, '4A', '5J', 'desc', 30, 1234, 'free', 1, 2]
    const change = (index: number, value: unknown) => good.map((old, i) => (i === index ? value : old))
    const rows = [
      good, null, 'x', [], change(0, 'x'), change(1, '5d'), change(2, 'toString'), change(3, 'up'), change(4, 22),
      change(4, 30.5), change(6, 'other'), change(5, null), change(5, -4), change(0, 1e12), change(8, 'x'),
    ]
    const text = JSON.stringify({ version: 1, answers: rows })
    expect(loadEarLog(memoryStorage({ [EAR_LOG_KEY]: text }))).toEqual([
      answer, { ...answer, ms: null }, { ...answer, ms: null }, { ...answer, sound: 1 },
    ])
  })

  it('works without storage', () => {
    expect(loadEarLog(null)).toEqual([])
    expect(saveEarLog(null, [answer])).toBe(false)
  })
})
