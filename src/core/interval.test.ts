// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import { getInterval, identifyInterval, INTERVALS, transpose, type Direction, type IntervalId } from './interval'
import { diatonicIndex, toMidi } from './note'
import { allSpellings, n } from './testUtils'

type Case = [from: string, interval: IntervalId, direction: Direction, to: string]

// All expected values in this file were worked out by hand.
const FROM_C4: Case[] = [
  ['C4', '2m', 'asc', 'Db4'],
  ['C4', '2M', 'asc', 'D4'],
  ['C4', '3m', 'asc', 'Eb4'],
  ['C4', '3M', 'asc', 'E4'],
  ['C4', '4J', 'asc', 'F4'],
  ['C4', '4A', 'asc', 'F#4'],
  ['C4', '5d', 'asc', 'Gb4'],
  ['C4', '5J', 'asc', 'G4'],
  ['C4', '6m', 'asc', 'Ab4'],
  ['C4', '6M', 'asc', 'A4'],
  ['C4', '7m', 'asc', 'Bb4'],
  ['C4', '7M', 'asc', 'B4'],
  ['C4', '8ve', 'asc', 'C5'],
  ['C4', '2m', 'desc', 'B3'],
  ['C4', '2M', 'desc', 'Bb3'],
  ['C4', '3m', 'desc', 'A3'],
  ['C4', '3M', 'desc', 'Ab3'],
  ['C4', '4J', 'desc', 'G3'],
  ['C4', '4A', 'desc', 'Gb3'],
  ['C4', '5d', 'desc', 'F#3'],
  ['C4', '5J', 'desc', 'F3'],
  ['C4', '6m', 'desc', 'E3'],
  ['C4', '6M', 'desc', 'Eb3'],
  ['C4', '7m', 'desc', 'D3'],
  ['C4', '7M', 'desc', 'Db3'],
  ['C4', '8ve', 'desc', 'C3'],
]

const COMMON: Case[] = [
  ['F3', '4J', 'desc', 'C3'],
  ['Eb3', '5J', 'desc', 'Ab2'],
  ['F2', '4J', 'asc', 'Bb2'],
  ['F2', '4A', 'asc', 'B2'],
  ['B1', '5d', 'asc', 'F2'],
  ['B1', '5J', 'asc', 'F#2'],
  ['E2', '3M', 'asc', 'G#2'],
  ['Bb1', '3m', 'asc', 'Db2'],
  ['C#2', '3M', 'asc', 'E#2'],
  ['A2', '6M', 'asc', 'F#3'],
  ['D3', '7m', 'desc', 'E2'],
  ['G2', '7M', 'desc', 'Ab1'],
  ['B0', '8ve', 'asc', 'B1'],
]

const OCTAVE_CROSSING: Case[] = [
  ['B3', '2m', 'asc', 'C4'],
  ['B3', '2M', 'asc', 'C#4'],
  ['Bb3', '2M', 'asc', 'C4'],
  ['A3', '3m', 'asc', 'C4'],
  ['E3', '6m', 'asc', 'C4'],
  ['B#3', '2m', 'asc', 'C#4'],
  ['B#3', '2M', 'asc', 'C##4'],
  ['B#3', '8ve', 'asc', 'B#4'],
  ['Cb4', '8ve', 'desc', 'Cb3'],
  ['Cb4', '2m', 'desc', 'Bb3'],
  ['Cb4', '2M', 'desc', 'Bbb3'],
  ['Db4', '2M', 'desc', 'Cb4'],
  ['C#4', '2m', 'desc', 'B#3'],
  ['Ab3', '3m', 'asc', 'Cb4'],
]

const DOUBLE_ACCIDENTALS: Case[] = [
  ['G#3', '3M', 'asc', 'B#3'],
  ['D#3', '3M', 'asc', 'F##3'],
  ['A#3', '3M', 'asc', 'C##4'],
  ['Gb3', '3m', 'asc', 'Bbb3'],
  ['Cb4', '3m', 'asc', 'Ebb4'],
  ['Db4', '3M', 'desc', 'Bbb3'],
  ['Ab3', '3M', 'desc', 'Fb3'],
  ['G#3', '7M', 'asc', 'F##4'],
  ['Gb2', '7M', 'desc', 'Abb1'],
  ['C#3', '4A', 'asc', 'F##3'],
  ['Db3', '5d', 'asc', 'Abb3'],
]

const ALL_CASES = [...FROM_C4, ...COMMON, ...OCTAVE_CROSSING, ...DOUBLE_ACCIDENTALS]

describe('interval table', () => {
  test('degrees, semitones and French names', () => {
    expect(INTERVALS.map((i) => [i.id, i.degree, i.semitones, i.name])).toEqual([
      ['2m', 2, 1, 'seconde mineure'],
      ['2M', 2, 2, 'seconde majeure'],
      ['3m', 3, 3, 'tierce mineure'],
      ['3M', 3, 4, 'tierce majeure'],
      ['4J', 4, 5, 'quarte juste'],
      ['4A', 4, 6, 'quarte augmentée'],
      ['5d', 5, 6, 'quinte diminuée'],
      ['5J', 5, 7, 'quinte juste'],
      ['6m', 6, 8, 'sixte mineure'],
      ['6M', 6, 9, 'sixte majeure'],
      ['7m', 7, 10, 'septième mineure'],
      ['7M', 7, 11, 'septième majeure'],
      ['8ve', 8, 12, 'octave juste'],
    ])
    expect(getInterval('4A').name).toBe('quarte augmentée')
  })
})

describe('transpose', () => {
  test.each(ALL_CASES)('%s %s %s = %s', (from, interval, direction, to) => {
    expect(transpose(n(from), interval, direction)).toEqual(n(to))
  })

  it('never spells C + 3m as D#', () => {
    expect(transpose(n('C2'), '3m', 'asc')).not.toEqual(n('D#2'))
  })

  test.each<[string, IntervalId, Direction]>([
    ['D##3', '3M', 'asc'], // F###
    ['A##3', '3M', 'asc'], // C###
    ['B##3', '7M', 'asc'], // A###
    ['Gbb3', '3m', 'asc'], // Bbbb
    ['Fbb3', '4J', 'asc'], // Bbbb
    ['Dbb4', '3M', 'desc'], // Bbbb
  ])('%s %s %s needs a triple accidental: null', (from, interval, direction) => {
    expect(transpose(n(from), interval, direction)).toBeNull()
  })
})

describe('identifyInterval', () => {
  test.each(ALL_CASES)('%s, %s %s -> %s', (from, interval, direction, to) => {
    expect(identifyInterval(n(from), n(to))).toEqual({ interval, direction })
  })

  it('tells 4A from 5d', () => {
    expect(identifyInterval(n('C3'), n('F#3'))).toEqual({ interval: '4A', direction: 'asc' })
    expect(identifyInterval(n('C3'), n('Gb3'))).toEqual({ interval: '5d', direction: 'asc' })
    expect(identifyInterval(n('F#3'), n('C3'))).toEqual({ interval: '4A', direction: 'desc' })
    expect(identifyInterval(n('Gb3'), n('C3'))).toEqual({ interval: '5d', direction: 'desc' })
  })

  it('tells Eb from D#', () => {
    expect(identifyInterval(n('C3'), n('Eb3'))).toEqual({ interval: '3m', direction: 'asc' })
    expect(identifyInterval(n('C3'), n('D#3'))).toBeNull()
  })

  test.each([
    ['C3', 'C3', 'unison'],
    ['C3', 'C#3', 'augmented unison'],
    ['D#3', 'Eb3', 'diminished second, same pitch'],
    ['C4', 'B#3', 'descending diminished second, same pitch'],
    ['B#3', 'Cb4', 'staff goes up, pitch goes down'],
    ['Cb4', 'B#3', 'staff goes down, pitch goes up'],
    ['C3', 'E#3', 'augmented third'],
    ['C3', 'Fb3', 'diminished fourth'],
    ['C3', 'C#4', 'augmented octave'],
    ['C3', 'D4', 'ninth'],
    ['C3', 'C5', 'double octave'],
  ])('%s -> %s is null (%s)', (from, to) => {
    expect(identifyInterval(n(from), n(to))).toBeNull()
  })
})

describe('properties over all spellings', () => {
  const starts = allSpellings([0, 1, 2, 3])
  const everyNote = allSpellings([-2, -1, 0, 1, 2, 3, 4, 5])

  for (const { id, degree, semitones } of INTERVALS) {
    for (const direction of ['asc', 'desc'] as const) {
      test(`${id} ${direction}`, () => {
        const sign = direction === 'asc' ? 1 : -1
        const opposite = direction === 'asc' ? 'desc' : 'asc'
        let found = 0
        for (const start of starts) {
          const target = transpose(start, id, direction)
          // Brute-force search, so that null is checked too.
          const matches = everyNote.filter(
            (note) =>
              toMidi(note) - toMidi(start) === sign * semitones &&
              diatonicIndex(note) - diatonicIndex(start) === sign * (degree - 1),
          )
          expect(target ? [target] : []).toEqual(matches)
          if (!target) continue
          found++
          expect(transpose(target, id, opposite)).toEqual(start)
          expect(identifyInterval(start, target)).toEqual({ interval: id, direction })
          expect(identifyInterval(target, start)).toEqual({ interval: id, direction: opposite })
        }
        expect(found).toBeGreaterThan(starts.length / 2)
      })
    }
  }
})
