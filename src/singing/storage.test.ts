// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import type { KeyValueStorage } from '../stats'
import { SINGING_KEY, EMPTY_SINGING, loadSinging, resetSinging, saveSinging, type SingingData } from './storage'

function memoryStorage(text?: string) {
  const items = new Map(text === undefined ? [] : [[SINGING_KEY, text]])
  const storage: KeyValueStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  }
  return { storage, items }
}

it('round-trips, then forgets', () => {
  const { storage, items } = memoryStorage()
  const data: SingingData = { level: 'N3' }
  expect(saveSinging(storage, data)).toBe(true)
  expect(loadSinging(storage)).toEqual(data)
  expect(resetSinging(storage)).toEqual(EMPTY_SINGING)
  expect(items.size).toBe(0)
})

it('replaces only what is invalid', () => {
  expect(loadSinging(memoryStorage('{"version":1,"level":4}').storage)).toEqual(EMPTY_SINGING)
  for (const text of ['nope', '[]', '{"version":9,"level":"N3"}']) {
    expect(loadSinging(memoryStorage(text).storage)).toEqual(EMPTY_SINGING)
  }
})

it('survives a blocked storage', () => {
  const fail = () => {
    throw new Error('blocked')
  }
  for (const storage of [null, { getItem: fail, setItem: fail, removeItem: fail }]) {
    expect(loadSinging(storage)).toEqual(EMPTY_SINGING)
    expect(saveSinging(storage, EMPTY_SINGING)).toBe(false)
    expect(resetSinging(storage)).toEqual(EMPTY_SINGING)
  }
})
