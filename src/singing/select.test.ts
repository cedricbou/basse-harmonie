// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import { createRng } from '../session/random'
import { degreeItems, intervalItems, itemKey, type SingingItem } from './items'
import { pickItem, weightOf, type Assessment } from './select'

const items = intervalItems('N1', 'asc')
const [third, major, fifth, octave] = items as [SingingItem, SingingItem, SingingItem, SingingItem]

function draw(last: Partial<Record<string, Assessment>>, count = 40_000) {
  const rng = createRng(12)
  const counts = new Map(items.map((item) => [item, 0]))
  let previous: SingingItem | null = null
  for (let i = 0; i < count; i++) {
    const item: SingingItem = pickItem(items, (key) => last[key], previous, rng)
    expect(item).not.toBe(previous)
    counts.set(item, counts.get(item)! + 1)
    previous = item
  }
  return (item: SingingItem) => counts.get(item)! / count
}

it('weighs the last self-assessment, an unseen item slightly more than a right one', () => {
  expect((['again', 'near', 'right', undefined] as const).map((last) => weightOf(third, last))).toEqual([4, 2, 1, 1.5])
})

it('asks less often for the degree 1, which the drone gives away', () => {
  const degrees = degreeItems('major', 'N1')
  const rng = createRng(5)
  let previous: SingingItem | null = null
  let tonics = 0
  for (let i = 0; i < 10_000; i++) {
    previous = pickItem(degrees, () => undefined, previous, rng)
    if (itemKey(previous) === 'd:major:1') tonics++
  }
  expect(tonics / 10_000).toBeGreaterThan(0.1)
  expect(tonics / 10_000).toBeLessThan(0.2)
})

it('brings back what is to work on, and never the same item twice in a row', () => {
  const share = draw({ [itemKey(third)]: 'again', [itemKey(major)]: 'near', [itemKey(fifth)]: 'right', [itemKey(octave)]: 'right' })
  expect(share(third)).toBeGreaterThan(1.7 * share(fifth))
  expect(share(third)).toBeGreaterThan(share(major))
  expect(share(major)).toBeGreaterThan(share(fifth))
  expect(share(octave)).toBeGreaterThan(0.1)
})

it('draws exactly by weight when nothing was just asked', () => {
  const rng = createRng(3)
  const total = 40_000
  let again = 0
  for (let i = 0; i < total; i++) {
    if (pickItem(items, (key) => (key === itemKey(third) ? 'again' : 'right'), null, rng) === third) again++
  }
  expect(again / total).toBeCloseTo(4 / 7, 1)
})

it('repeats an item only when it is alone', () => {
  expect(pickItem([third], () => 'again', third, Math.random)).toBe(third)
  // An rng returning exactly 1 stays in bounds.
  expect(pickItem(items, () => undefined, null, () => 1)).toBe(octave)
})
