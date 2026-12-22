// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import type { KeyValueStorage } from '../stats'
import { itemOfKey } from './items'
import {
  chosenItems, EMPTY_SINGING, hasSingingResults, itemsAt, lastOf, loadSinging, recordAssessment, resetSinging, saveSinging, SINGING_KEY, type SingingData,
} from './storage'

function memoryStorage(text?: string) {
  const items = new Map(text === undefined ? [] : [[SINGING_KEY, text]])
  const storage: KeyValueStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  }
  return { storage, items }
}
const load = (data: object) => loadSinging(memoryStorage(JSON.stringify({ version: 1, ...data })).storage)

const fifth = itemOfKey('i:5J:asc')!
const third = itemOfKey('d:minor:b3')!

it('round-trips, then forgets the results only', () => {
  const { storage } = memoryStorage()
  const data: SingingData = recordAssessment(
    {
      level: 'N3', mode: 'intervals', direction: 'mixed', degreeLevel: 'N2', scale: 'minor', tonic: 9,
      range: { low: 44, high: 63 }, hinted: true, results: {},
    },
    fifth, 'near',
  )
  expect(saveSinging(storage, data)).toBe(true)
  expect(loadSinging(storage)).toEqual(data)
  const kept = { ...data, results: {} }
  expect(resetSinging(storage, data)).toEqual(kept)
  expect(loadSinging(storage)).toEqual(kept)
})

it('reads what was written before the exercise existed', () => {
  expect(loadSinging(memoryStorage('{"level":"N3","version":1}').storage)).toEqual({ ...EMPTY_SINGING, level: 'N3' })
})

it('replaces only what is invalid', () => {
  expect(load({
    level: 4, mode: 'sing', direction: 'up', degreeLevel: 'N9', scale: 'dorian', tonic: 12, range: { low: 43, high: 50 }, hinted: 1, results: [],
  })).toEqual(EMPTY_SINGING)
  expect(load({ tonic: -1 }).tonic).toBe(0)
  expect(load({ tonic: 2.5 }).tonic).toBe(0)
  expect(load({ level: 'N2', range: { low: 43, high: 62, voice: 'x' } })).toEqual({ ...EMPTY_SINGING, level: 'N2', range: { low: 43, high: 62 } })
  for (const text of ['nope', '[]', '{"version":9,"level":"N3"}']) {
    expect(loadSinging(memoryStorage(text).storage)).toEqual(EMPTY_SINGING)
  }
})

it('keeps the valid results only', () => {
  expect(load({
    results: {
      'i:5J:asc': ['again', 3, 1, 2], 'i:3M:asc': ['near', -1, 2.5, 'x'], 'i:3m:asc': ['near'], 'i:4J:asc': ['good', 1, 0, 0],
      'i:5d:asc': ['again', 1, 0, 0], 'd:major:8': ['again', 1, 0, 0], unknown: ['right', 1, 0, 0], 'i:7m:asc': 'right', 'i:7M:asc': null,
    },
  }).results).toEqual({ 'i:5J:asc': ['again', 3, 1, 2], 'i:3M:asc': ['near', 0, 0, 0], 'i:3m:asc': ['near', 0, 0, 0] })
})

it('remembers the last self-assessment and counts them all', () => {
  let data = recordAssessment(EMPTY_SINGING, fifth, 'again')
  data = recordAssessment(data, fifth, 'right')
  data = recordAssessment(data, third, 'again')
  expect(data.results).toEqual({ 'i:5J:asc': ['right', 1, 0, 1], 'd:minor:b3': ['again', 0, 0, 1] })
  expect(lastOf(data)('i:5J:asc')).toBe('right')
  expect(lastOf(data)('i:3M:asc')).toBeUndefined()
  expect(itemsAt(data, 'again')).toEqual([third])
})

it('replaces an answer changed at once instead of counting it twice', () => {
  const data = recordAssessment(recordAssessment(EMPTY_SINGING, fifth, 'again'), fifth, 'near', 'again')
  expect(data.results).toEqual({ 'i:5J:asc': ['near', 0, 1, 0] })
})

it('asks for what was chosen in each mode', () => {
  const data: SingingData = { ...EMPTY_SINGING, level: 'N2', degreeLevel: 'N3', direction: 'mixed' }
  expect(chosenItems(data)).toHaveLength(12)
  expect(chosenItems({ ...data, mode: 'intervals' })).toHaveLength(14)
})

it('tells whether there are results to erase', () => {
  expect(hasSingingResults({ ...EMPTY_SINGING, level: 'N3' })).toBe(false)
  expect(hasSingingResults(recordAssessment(EMPTY_SINGING, fifth, 'right'))).toBe(true)
})

it('survives a blocked storage', () => {
  const fail = () => {
    throw new Error('blocked')
  }
  for (const storage of [null, { getItem: fail, setItem: fail, removeItem: fail }]) {
    expect(loadSinging(storage)).toEqual(EMPTY_SINGING)
    expect(saveSinging(storage, EMPTY_SINGING)).toBe(false)
    expect(resetSinging(storage, EMPTY_SINGING)).toEqual(EMPTY_SINGING)
  }
})
