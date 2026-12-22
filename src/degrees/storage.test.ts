// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import type { KeyValueStorage } from '../stats'
import { ANSWERS_LIMIT, recordAnswer, recordSeries } from './results'
import { DEGREES_KEY, EMPTY_DEGREES, hasDegreesResults, loadDegrees, resetDegrees, saveDegrees, type DegreesData } from './storage'

function memoryStorage(text?: string) {
  const items = new Map(text === undefined ? [] : [[DEGREES_KEY, text]])
  const storage: KeyValueStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  }
  return { storage, items }
}

it('round-trips, then forgets the results only', () => {
  const { storage } = memoryStorage()
  const stage = { mode: 'minor', level: 'N3' } as const
  const chosen: DegreesData = { ...EMPTY_DEGREES, ...stage, tonic: 6, autoResolve: false, toldInnerTonic: true }
  expect(hasDegreesResults(chosen)).toBe(false)
  const data = recordSeries(recordAnswer(chosen, stage, { asked: '8', chosen: '7', ms: null }), { ...stage, tonic: 6 }, 13)
  expect(hasDegreesResults(data)).toBe(true)
  expect(saveDegrees(storage, data)).toBe(true)
  expect(loadDegrees(storage)).toEqual(data)
  const kept = { ...data, results: {} }
  expect(resetDegrees(storage, data)).toEqual(kept)
  expect(loadDegrees(storage)).toEqual(kept)
})

it('replaces only what is invalid', () => {
  expect(loadDegrees(memoryStorage('{"version":1,"mode":"dorian","level":"N2"}').storage)).toEqual({ ...EMPTY_DEGREES, level: 'N2' })
  for (const text of ['nope', '[]', '{"version":9,"level":"N3"}']) {
    expect(loadDegrees(memoryStorage(text).storage)).toEqual(EMPTY_DEGREES)
  }
})

it('reads what the foundation saved, before any result', () => {
  expect(loadDegrees(memoryStorage('{"mode":"minor","level":"N2","version":1}').storage)).toEqual({
    ...EMPTY_DEGREES, mode: 'minor', level: 'N2',
  })
})

it('reads this very text for ever', () => {
  const text =
    '{"mode":"major","level":"N1","tonic":2,"autoResolve":false,"toldInnerTonic":true,' +
    '"results":{"major/N1":{"answers":[["3","5",1840],["8","1",null]],"best":{"0":12,"2":9}}},"version":1}'
  expect(loadDegrees(memoryStorage(text).storage)).toEqual({
    mode: 'major', level: 'N1', tonic: 2, autoResolve: false, toldInnerTonic: true,
    results: {
      'major/N1': { answers: [{ asked: '3', chosen: '5', ms: 1840 }, { asked: '8', chosen: '1', ms: null }], best: { 0: 12, 2: 9 } },
    },
  })
})

it('drops invalid results one by one', () => {
  const answers = [['3', '5', -4], ['b3', '3', 1], ['2', '1', 1], ['1', '8', 1], ['x'], null, ['5', '5', 900]]
  const best = { 0: 13, 1: 16, 2: 'a', 12: 14, x: 12 }
  const results = { 'major/N1': { answers, best }, 'minor/N2': 'no', 'dorian/N1': { answers, best }, 'minor/N1': {} }
  const data = loadDegrees(memoryStorage(JSON.stringify({ version: 1, tonic: 12, autoResolve: 1, results })).storage)
  expect(data).toEqual({
    ...EMPTY_DEGREES,
    results: {
      'major/N1': { answers: [{ asked: '3', chosen: '5', ms: null }, { asked: '5', chosen: '5', ms: 900 }], best: { 0: 13 } },
      'minor/N1': { answers: [], best: {} },
    },
  })
})

it('stays small, whatever it is given', () => {
  const rows = Array.from({ length: ANSWERS_LIMIT + 50 }, (_, i) => ['#4', 'b7', 10000 + i])
  const { storage, items } = memoryStorage()
  const results = Object.fromEntries(['major', 'minor'].flatMap((mode) => ['N1', 'N2', 'N3'].map((n) => [`${mode}/${n}`, { answers: rows }])))
  const data = loadDegrees(memoryStorage(JSON.stringify({ version: 1, results })).storage)
  expect(data.results['major/N3']!.answers).toHaveLength(ANSWERS_LIMIT)
  expect(data.results['major/N3']!.answers.at(-1)!.ms).toBe(10000 + ANSWERS_LIMIT + 49)
  saveDegrees(storage, data)
  expect(items.get(DEGREES_KEY)!.length).toBeLessThan(40_000)
})

it('survives a blocked storage', () => {
  const fail = () => {
    throw new Error('blocked')
  }
  for (const storage of [null, { getItem: fail, setItem: fail, removeItem: fail }]) {
    expect(loadDegrees(storage)).toEqual(EMPTY_DEGREES)
    expect(saveDegrees(storage, EMPTY_DEGREES)).toBe(false)
    expect(resetDegrees(storage, EMPTY_DEGREES)).toEqual(EMPTY_DEGREES)
  }
})
