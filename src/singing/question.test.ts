// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import { getDegree, TONICS } from '../core/degree'
import { getInterval, identifyInterval } from '../core/interval'
import { toMidi } from '../core/note'
import { createRng } from '../session/random'
import { ALL_ITEMS, type SingingItem } from './items'
import { questionsFor, singingQuestion, tonicIn } from './question'
import { HIGHEST_LIMIT, LOWEST_LIMIT, MIN_WIDTH, type VocalRange } from './range'

/** Every range allowed. */
const RANGES: VocalRange[] = []
for (let low = LOWEST_LIMIT; low <= HIGHEST_LIMIT; low++) {
  for (let high = low + MIN_WIDTH; high <= HIGHEST_LIMIT; high++) RANGES.push({ low, high })
}
const mod12 = (value: number) => ((value % 12) + 12) % 12

it('keeps every note sung within any range, for every interval, spelled properly', () => {
  // A few ranges of each width are enough: spelling repeats every octave.
  for (const range of RANGES.filter(({ low, high }) => high - low <= MIN_WIDTH + 1 || low % 7 === 0)) {
    for (const item of ALL_ITEMS) {
      if (item.kind !== 'interval') continue
      const questions = questionsFor(item, range, 0)
      expect(new Set(questions.map(({ reference }) => toMidi(reference))).size).toBeGreaterThanOrEqual(3)
      for (const { reference, target } of questions) {
        for (const note of [reference, target]) {
          expect(toMidi(note)).toBeGreaterThanOrEqual(range.low)
          expect(toMidi(note)).toBeLessThanOrEqual(range.high)
          expect(Math.abs(note.accidental)).toBeLessThan(2)
        }
        const found = identifyInterval(reference, target)!
        expect(getInterval(found.interval).semitones).toBe(getInterval(item.interval).semitones)
        expect(found.direction).toBe(item.direction)
      }
    }
  }
}, 30_000)

it('keeps every degree within any range, in every key', () => {
  for (const range of RANGES) {
    for (const item of ALL_ITEMS) {
      if (item.kind !== 'degree') continue
      TONICS[item.scale].forEach((_, tonic) => {
        const questions = questionsFor(item, range, tonic)
        if (questions.length === 0) throw new Error(`${JSON.stringify({ range, item, tonic })}`)
        for (const { reference, target } of questions) {
          const midi = toMidi(target)
          if (midi < range.low || midi > range.high) throw new Error(`${JSON.stringify({ range, item, tonic, midi })}`)
          if (mod12(midi - tonic) !== getDegree(item.degree).semitones) throw new Error('wrong degree')
          if (mod12(toMidi(reference)) !== tonic) throw new Error('wrong tonic')
          if (toMidi(reference) < LOWEST_LIMIT) throw new Error('tonic too low to be heard well')
          // Hearing the tonic again must not give the answer.
          if (toMidi(reference) === midi) throw new Error('the reference is the answer')
        }
      })
    }
  }
}, 30_000)

it('settles the key from the lowest tonic of the range', () => {
  expect(toMidi(tonicIn({ low: 43, high: 62 }, 'major', 0))).toBe(48)
  expect(toMidi(tonicIn({ low: 43, high: 62 }, 'minor', 7))).toBe(43)
  for (const range of RANGES) {
    for (let tonic = 0; tonic < 12; tonic++) {
      const midi = toMidi(tonicIn(range, 'major', tonic))
      expect(midi - range.low).toBeGreaterThanOrEqual(0)
      expect(midi - range.low).toBeLessThan(12)
    }
  }
})

it('changes the notes from one question to the next, even for a single item', () => {
  const rng = createRng(4)
  const range = { low: 43, high: 43 + MIN_WIDTH }
  const octave: SingingItem = { kind: 'interval', interval: '8ve', direction: 'asc' }
  let last = singingQuestion(octave, range, 0, rng, null)
  const starts = new Set<number>()
  for (let i = 0; i < 100; i++) {
    const next = singingQuestion(octave, range, 0, rng, last)
    expect(toMidi(next.reference)).not.toBe(toMidi(last.reference))
    starts.add(toMidi(next.reference))
    last = next
  }
  expect(starts.size).toBe(3)
  // One octave only: the same question comes back rather than none.
  const degree: SingingItem = { kind: 'degree', scale: 'major', degree: '3' }
  const only = singingQuestion(degree, range, 0, rng, null)
  expect(singingQuestion(degree, range, 0, rng, only)).toEqual(only)
})
