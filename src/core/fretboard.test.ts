// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import {
  HIGHEST_MIDI,
  isInRange,
  LOWEST_MIDI,
  midiToPositions,
  noteToPositions,
  positionToMidi,
  spellingsForPosition,
  STRING_NUMBERS,
  type Position,
  type StringNumber,
} from './fretboard'
import { toMidi } from './note'
import { n } from './testUtils'

const at = (string: StringNumber, fret: number): Position => ({ string, fret })

test.each<[StringNumber, number, number]>([
  [5, 0, 23],
  [4, 0, 28],
  [3, 0, 33],
  [2, 0, 38],
  [1, 0, 43],
  [5, 12, 35],
  [1, 12, 55],
  [3, 3, 36],
])('string %i fret %i = midi %i', (string, fret, midi) => {
  expect(positionToMidi(at(string, fret))).toBe(midi)
})

test.each<[string, Position[]]>([
  ['B0', [at(5, 0)]],
  ['C1', [at(5, 1)]],
  ['E1', [at(4, 0), at(5, 5)]],
  ['B1', [at(3, 2), at(4, 7), at(5, 12)]],
  ['C2', [at(3, 3), at(4, 8)]],
  ['D2', [at(2, 0), at(3, 5), at(4, 10)]],
  ['G2', [at(1, 0), at(2, 5), at(3, 10)]],
  ['D3', [at(1, 7), at(2, 12)]],
  ['G3', [at(1, 12)]],
  ['Cb1', [at(5, 0)]],
  ['Bb0', []],
  ['G#3', []],
])('positions of %s', (text, expected) => {
  expect(noteToPositions(n(text))).toEqual(expected)
})

test('enharmonic notes share their positions', () => {
  expect(noteToPositions(n('D#2'))).toEqual(noteToPositions(n('Eb2')))
})

test('non-integer pitch has no position', () => {
  expect(midiToPositions(36.5)).toEqual([])
})

test('range is B0 to G3, sounding', () => {
  expect([LOWEST_MIDI, HIGHEST_MIDI]).toEqual([23, 55])
  expect(['B0', 'Cb1', 'G3', 'F##3', 'E2'].map((t) => isInRange(n(t)))).toEqual(Array(5).fill(true))
  expect(['Bb0', 'A#0', 'G#3', 'Ab3', 'G4'].map((t) => isInRange(n(t)))).toEqual(
    Array(5).fill(false),
  )
})

test('the 65 positions round trip, and every pitch in range is playable', () => {
  let count = 0
  for (const string of STRING_NUMBERS) {
    for (let fret = 0; fret <= 12; fret++) {
      count++
      expect(midiToPositions(positionToMidi(at(string, fret)))).toContainEqual(at(string, fret))
    }
  }
  expect(count).toBe(65)
  for (let midi = 23; midi <= 55; midi++) expect(midiToPositions(midi)).not.toEqual([])
})

describe('spellingsForPosition', () => {
  it('lists every spelling, simplest first', () => {
    expect(spellingsForPosition(at(3, 3))).toEqual([n('C2'), n('B#1'), n('Dbb2')])
    expect(spellingsForPosition(at(1, 1))).toEqual([n('G#2'), n('Ab2')])
    expect(spellingsForPosition(at(5, 0))).toEqual([n('B0'), n('Cb1'), n('A##0')])
  })

  it('can leave out double accidentals', () => {
    expect(spellingsForPosition(at(3, 3), 1)).toEqual([n('C2'), n('B#1')])
    expect(spellingsForPosition(at(3, 3), 0)).toEqual([n('C2')])
    expect(spellingsForPosition(at(1, 1), 0)).toEqual([])
  })

  it('keeps the pitch', () => {
    for (const note of spellingsForPosition(at(2, 9))) expect(toMidi(note)).toBe(47)
  })
})
