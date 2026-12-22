// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import {
  diatonicIndex,
  formatNote,
  fromDiatonicIndex,
  isEnharmonic,
  isSameSpelling,
  parseNote,
  pitchClass,
  toMidi,
  toWritten,
} from './note'
import { allSpellings, n } from './testUtils'

describe('toMidi', () => {
  test.each([
    ['C4', 60],
    ['B#3', 60],
    ['Dbb4', 60],
    ['Cb4', 59],
    ['B3', 59],
    ['A##3', 59],
    ['B##3', 61],
    ['Cbb4', 58],
    ['A4', 69],
    ['F##2', 43],
    ['Bbb1', 33],
    ['B0', 23],
    ['E1', 28],
    ['G3', 55],
    ['C-1', 0],
  ])('%s = %i', (text, midi) => {
    expect(toMidi(n(text))).toBe(midi)
  })
})

test.each([
  ['C4', 0],
  ['B#3', 0],
  ['Cb4', 11],
  ['Cb-1', 11],
  ['F#2', 6],
  ['Gb2', 6],
])('pitchClass(%s) = %i', (text, expected) => {
  expect(pitchClass(n(text))).toBe(expected)
})

describe('equality', () => {
  it('separates spelling from pitch', () => {
    expect(isSameSpelling(n('Eb3'), n('Eb3'))).toBe(true)
    expect(isSameSpelling(n('Eb3'), n('D#3'))).toBe(false)
    expect(isEnharmonic(n('Eb3'), n('D#3'))).toBe(true)
  })

  it('handles octave numbers around B/C', () => {
    expect(isEnharmonic(n('B#3'), n('C4'))).toBe(true)
    expect(isEnharmonic(n('B#3'), n('C3'))).toBe(false)
    expect(isEnharmonic(n('Cb4'), n('B3'))).toBe(true)
    expect(isSameSpelling(n('C3'), n('C4'))).toBe(false)
  })
})

describe('formatNote', () => {
  test.each([
    ['Eb3', 'E♭', 'Mi♭'],
    ['F#2', 'F♯', 'Fa♯'],
    ['Bbb1', 'B♭♭', 'Si♭♭'],
    ['F##2', 'F♯♯', 'Fa♯♯'],
    ['C2', 'C', 'Do'],
    ['D2', 'D', 'Ré'],
    ['G2', 'G', 'Sol'],
    ['A2', 'A', 'La'],
  ])('%s', (text, anglo, solfege) => {
    expect(formatNote(n(text))).toBe(anglo)
    expect(formatNote(n(text), 'solfege')).toBe(solfege)
  })

  it('appends the octave on request', () => {
    expect(formatNote(n('Eb3'), 'anglo', { withOctave: true })).toBe('E♭3')
    expect(formatNote(n('Eb3'), 'solfege', { withOctave: true })).toBe('Mi♭3')
  })
})

describe('parseNote', () => {
  it('reads letter, accidental and octave', () => {
    expect(parseNote('Eb3')).toEqual({ letter: 'E', accidental: -1, octave: 3 })
    expect(parseNote('F##2')).toEqual({ letter: 'F', accidental: 2, octave: 2 })
    expect(parseNote('Bbb1')).toEqual({ letter: 'B', accidental: -2, octave: 1 })
    expect(parseNote('C-1')).toEqual({ letter: 'C', accidental: 0, octave: -1 })
  })

  test.each(['', 'H2', 'eb3', 'C', 'C###2', 'Cbbb2', 'C#b2', 'C2 '])('rejects "%s"', (text) => {
    expect(parseNote(text)).toBeNull()
  })
})

test('toWritten raises by one octave and keeps the spelling', () => {
  expect(toWritten(n('B0'))).toEqual(n('B1'))
  expect(toWritten(n('G3'))).toEqual(n('G4'))
  expect(toWritten(n('Cb2'))).toEqual(n('Cb3'))
})

test('diatonicIndex ignores accidentals and is reversible', () => {
  expect(diatonicIndex(n('C0'))).toBe(0)
  expect(diatonicIndex(n('B#3'))).toBe(27)
  expect(diatonicIndex(n('Cb4'))).toBe(28)
  expect(fromDiatonicIndex(-1)).toEqual({ letter: 'B', octave: -1 })
  for (const { letter, octave } of allSpellings([-1, 0, 4])) {
    expect(fromDiatonicIndex(diatonicIndex({ letter, octave }))).toEqual({ letter, octave })
  }
})
