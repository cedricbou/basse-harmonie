// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import { createRng } from '../session/random'
import { degreeItems, intervalItems } from './items'
import { assess, check, createSinging, hearAgain, imagined, nextSinging, retry, toImagine, toWorkOn, type SingingConfig } from './session'

const rng = createRng(1)
const none = () => undefined
const intervals: SingingConfig = {
  mode: 'intervals', items: intervalItems('N1', 'asc'), range: { low: 43, high: 62 }, scale: 'major', tonic: 0,
}
const degrees: SingingConfig = { ...intervals, mode: 'degrees', items: degreeItems('major', 'N1') }

it('goes from hearing to imagining, singing, then checking', () => {
  const start = createSinging(intervals, none, rng)
  expect(start.phase).toBe('reference')
  const silent = toImagine(start, start.turn)
  expect(silent.phase).toBe('imagine')
  const singing = imagined(silent, silent.turn)
  expect(singing.phase).toBe('sing')
  expect(check(singing).phase).toBe('checked')
})

it('can skip the waiting, but not check before being asked to sing', () => {
  const start = createSinging(intervals, none, rng)
  expect(check(start)).toBe(start)
  expect(imagined(start, start.turn).phase).toBe('sing')
})

it('starts the silence over when the reference is heard again, not the singing', () => {
  const start = createSinging(degrees, none, rng)
  const silent = toImagine(start, start.turn)
  expect(hearAgain(silent).phase).toBe('reference')
  const singing = imagined(silent, silent.turn)
  expect(hearAgain(singing)).toBe(singing)
})

it('settles the key before the first degree only', () => {
  const start = createSinging(degrees, none, rng)
  expect(start.phase).toBe('install')
  const checked = assess(check(imagined(start, start.turn)), 'right')
  expect(nextSinging(checked, none, rng).phase).toBe('imagine')
  expect(retry(checked).phase).toBe('imagine')
})

it('ignores what comes late from a previous turn', () => {
  const start = createSinging(intervals, none, rng)
  const again = retry(assess(check(imagined(start, start.turn)), 'near'))
  expect(toImagine(again, start.turn)).toBe(again)
  expect(imagined(again, start.turn)).toBe(again)
})

it('keeps the first attempt only', () => {
  const start = createSinging(intervals, none, rng)
  const checked = check(imagined(start, start.turn))
  // Nothing goes on before the self-assessment.
  expect(retry(checked)).toBe(checked)
  expect(nextSinging(checked, none, rng)).toBe(checked)
  const assessed = assess(assess(checked, 'again'), 'near')
  expect(assessed.results.map(({ assessment }) => assessment)).toEqual(['near'])
  const again = retry(assessed)
  expect(again.question).toBe(assessed.question)
  expect(again.attempt).toBe(1)
  const rechecked = check(imagined(again, again.turn))
  expect(assess(rechecked, 'right')).toBe(rechecked)
  expect(rechecked.results).toEqual(assessed.results)
  const next = nextSinging(rechecked, none, rng)
  expect(next.attempt).toBe(0)
  expect(next.assessment).toBeNull()
  expect(next.question.item).not.toEqual(assessed.question.item)
})

it('lists what is still to work on at the end', () => {
  const [a, b] = intervals.items
  const only = (item: typeof a) => ({ ...intervals, items: [item!] })
  let state = createSinging(only(a), none, rng)
  state = assess(check(imagined(state, state.turn)), 'again')
  expect(toWorkOn(state)).toEqual([a])
  state = nextSinging(state, none, rng)
  expect(state.question.item).toEqual(a)
  state = assess(check(imagined(state, state.turn)), 'right')
  expect(toWorkOn(state)).toEqual([])
  state = nextSinging({ ...state, config: only(b) }, none, rng)
  state = assess(check(imagined(state, state.turn)), 'again')
  expect(toWorkOn(state)).toEqual([b])
})
