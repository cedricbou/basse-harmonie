// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import type { KeyValueStorage } from '../stats'
import { DEGREES_KEY, EMPTY_DEGREES, loadDegrees, resetDegrees, saveDegrees, type DegreesData } from './storage'

function memoryStorage(text?: string) {
  const items = new Map(text === undefined ? [] : [[DEGREES_KEY, text]])
  const storage: KeyValueStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  }
  return { storage, items }
}

it('round-trips, then forgets', () => {
  const { storage, items } = memoryStorage()
  const data: DegreesData = { mode: 'minor', level: 'N3' }
  expect(saveDegrees(storage, data)).toBe(true)
  expect(loadDegrees(storage)).toEqual(data)
  expect(resetDegrees(storage)).toEqual(EMPTY_DEGREES)
  expect(items.size).toBe(0)
})

it('replaces only what is invalid', () => {
  expect(loadDegrees(memoryStorage('{"version":1,"mode":"dorian","level":"N2"}').storage)).toEqual({ ...EMPTY_DEGREES, level: 'N2' })
  for (const text of ['nope', '[]', '{"version":9,"level":"N3"}']) {
    expect(loadDegrees(memoryStorage(text).storage)).toEqual(EMPTY_DEGREES)
  }
})

it('survives a blocked storage', () => {
  const fail = () => {
    throw new Error('blocked')
  }
  for (const storage of [null, { getItem: fail, setItem: fail, removeItem: fail }]) {
    expect(loadDegrees(storage)).toEqual(EMPTY_DEGREES)
    expect(saveDegrees(storage, EMPTY_DEGREES)).toBe(false)
    expect(resetDegrees(storage)).toEqual(EMPTY_DEGREES)
  }
})
