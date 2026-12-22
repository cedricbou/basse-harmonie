// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import type { LevelId } from '../core/levels'
import { ALL_ITEMS, degreeItems, intervalItems, itemKey, itemOfKey } from './items'

const LEVELS: readonly LevelId[] = ['N1', 'N2', 'N3']

it('follows the existing levels, a tritone being a single thing to sing', () => {
  expect(LEVELS.map((level) => intervalItems(level, 'asc').length)).toEqual([4, 7, 12])
  expect(intervalItems('N1', 'mixed').map(itemKey)).toEqual([
    'i:3m:asc', 'i:3M:asc', 'i:5J:asc', 'i:8ve:asc', 'i:3m:desc', 'i:3M:desc', 'i:5J:desc', 'i:8ve:desc',
  ])
  expect(intervalItems('N3', 'desc').map(itemKey)).toContain('i:4A:desc')
  expect(intervalItems('N3', 'desc').map(itemKey)).not.toContain('i:5d:desc')
})

it('follows the degrees of the mode, 1 and 8 being the same one', () => {
  expect(degreeItems('minor', 'N1').map(itemKey)).toEqual(['d:minor:1', 'd:minor:b3', 'd:minor:5'])
  expect(LEVELS.map((level) => degreeItems('major', level).length)).toEqual([3, 7, 12])
})

it('keeps a bounded set of permanent keys, which can be read back', () => {
  const keys = ALL_ITEMS.map(itemKey)
  expect(new Set(keys).size).toBe(48)
  for (const item of ALL_ITEMS) expect(itemOfKey(itemKey(item))).toEqual(item)
  for (const key of ['', 'i:5d:asc', 'd:major:8', 'i:3M', 'constructor']) expect(itemOfKey(key)).toBeNull()
})
