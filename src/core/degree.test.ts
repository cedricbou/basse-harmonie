// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import {
  choiceLabel,
  DEGREE_IDS,
  degreeChoice,
  degreeNote,
  droneNote,
  getDegree,
  installationPhrase,
  isDegreeId,
  levelChoices,
  levelDegrees,
  resolution,
  SCALE_MODES,
  SCALES,
  TONICS,
  type DegreeId,
  type ScaleMode,
} from './degree'
import { formatNote, pitchClass, toMidi, type Note } from './note'
import { n } from './testUtils'

const names = (drone: Note, ids: readonly DegreeId[]) => ids.map((id) => formatNote(degreeNote(drone, id))).join(' ')
const keys = (mode: ScaleMode) => TONICS[mode].map((tonic) => droneNote(tonic, 'low'))

it('keeps the ids that are saved', () => {
  expect(DEGREE_IDS.join(' ')).toBe('1 b2 2 b3 3 4 #4 5 b6 6 b7 7 8')
  expect(DEGREE_IDS.map((id) => getDegree(id).semitones)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  expect(DEGREE_IDS.map((id) => getDegree(id).label).join(' ')).toBe('1 ♭2 2 ♭3 3 4 ♯4/♭5 5 ♭6 6 ♭7 7 8')
  expect(isDegreeId('b3')).toBe(true)
  for (const value of ['b5', 3, null, 'constructor']) expect(isDegreeId(value)).toBe(false)
})

test('levels', () => {
  const at = (mode: ScaleMode) => (['N1', 'N2', 'N3'] as const).map((level) => levelDegrees(mode, level).join(' '))
  expect(at('major')).toEqual(['1 3 5 8', '1 2 3 4 5 6 7 8', '1 b2 2 b3 3 4 #4 5 b6 6 b7 7 8'])
  expect(at('minor')).toEqual(['1 b3 5 8', '1 2 b3 4 5 b6 b7 8', '1 b2 2 b3 3 4 #4 5 b6 6 b7 7 8'])
  expect(levelChoices('minor', 'N1')).toEqual(['1', 'b3', '5'])
  expect(levelChoices('major', 'N3')).toHaveLength(12)
  expect([degreeChoice('8'), degreeChoice('1'), degreeChoice('b7')]).toEqual(['1', '1', 'b7'])
  expect([choiceLabel('1'), choiceLabel('8'), choiceLabel('#4')]).toEqual(['1 ou 8', '1 ou 8', '♯4/♭5'])
})

describe('keys', () => {
  it('covers the 12 pitches in order, without a tonic outside of its octave', () => {
    for (const mode of SCALE_MODES) {
      expect(keys(mode).map(toMidi)).toEqual([36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47])
      expect(TONICS[mode].map((tonic) => toMidi(droneNote(tonic, 'mid')))[0]).toBe(48)
    }
  })

  it('spells the scales of every key', () => {
    expect(keys('major').map((key) => names(key, SCALES.major))).toEqual([
      'C D E F G A B C',
      'D♭ E♭ F G♭ A♭ B♭ C D♭',
      'D E F♯ G A B C♯ D',
      'E♭ F G A♭ B♭ C D E♭',
      'E F♯ G♯ A B C♯ D♯ E',
      'F G A B♭ C D E F',
      'F♯ G♯ A♯ B C♯ D♯ E♯ F♯',
      'G A B C D E F♯ G',
      'A♭ B♭ C D♭ E♭ F G A♭',
      'A B C♯ D E F♯ G♯ A',
      'B♭ C D E♭ F G A B♭',
      'B C♯ D♯ E F♯ G♯ A♯ B',
    ])
    expect(keys('minor').map((key) => names(key, SCALES.minor))).toEqual([
      'C D E♭ F G A♭ B♭ C',
      'C♯ D♯ E F♯ G♯ A B C♯',
      'D E F G A B♭ C D',
      'E♭ F G♭ A♭ B♭ C♭ D♭ E♭',
      'E F♯ G A B C D E',
      'F G A♭ B♭ C D♭ E♭ F',
      'F♯ G♯ A B C♯ D E F♯',
      'G A B♭ C D E♭ F G',
      'G♯ A♯ B C♯ D♯ E F♯ G♯',
      'A B C D E F G A',
      'B♭ C D♭ E♭ F G♭ A♭ B♭',
      'B C♯ D E F♯ G A B',
    ])
  })

  it('needs a double accidental for six chromatic degrees only', () => {
    const doubles = SCALE_MODES.flatMap((mode) =>
      keys(mode).flatMap((key) =>
        DEGREE_IDS.filter((id) => Math.abs(degreeNote(key, id).accidental) === 2).map(
          (id) => `${mode} ${formatNote(key)} ${id} ${names(key, [id])}`,
        ),
      ),
    )
    expect(doubles).toEqual([
      'major D♭ b2 E♭♭', 'major D♭ b6 B♭♭', 'major A♭ b2 B♭♭', 'minor C♯ #4 F♯♯', 'minor G♯ #4 C♯♯', 'minor G♯ 7 F♯♯',
    ])
  })

  it('plays every degree at its pitch, one octave above the drone', () => {
    const played: number[] = []
    for (const mode of SCALE_MODES) {
      for (const tonic of TONICS[mode]) {
        for (const register of ['low', 'mid'] as const) {
          const drone = droneNote(tonic, register)
          for (const id of DEGREE_IDS) {
            const note = degreeNote(drone, id)
            expect(note).not.toBeNull()
            expect(toMidi(note)).toBe(toMidi(drone) + 12 + getDegree(id).semitones)
            played.push(toMidi(note))
          }
          expect(pitchClass(degreeNote(drone, '8'))).toBe(pitchClass(drone))
        }
      }
    }
    expect([Math.min(...played), Math.max(...played)]).toEqual([toMidi(n('C3')), toMidi(n('B5'))])
  })
})

describe('resolutions', () => {
  const all = (mode: ScaleMode) => DEGREE_IDS.map((id) => resolution(mode, id).join('-'))
  test('major', () => {
    expect(all('major')).toEqual([
      '1', 'b2-1', '2-1', 'b3-2-1', '3-2-1', '4-3-2-1', '#4-5-1', '5-1', 'b6-5-1', '6-7-8', 'b7-8', '7-8', '8',
    ])
  })
  test('minor', () => {
    expect(all('minor')).toEqual([
      '1', 'b2-1', '2-1', 'b3-2-1', '3-2-1', '4-b3-2-1', '#4-5-1', '5-1', 'b6-5-1', '6-7-8', 'b7-8', '7-8', '8',
    ])
  })
  it('falls from 5 to the lower tonic', () => {
    expect(resolution('major', '5').map((id) => toMidi(degreeNote(n('A2'), id)))).toEqual([64, 57])
  })
})

test('installation phrase', () => {
  expect(installationPhrase('major').join('-')).toBe('1-2-3-4-5-3-1')
  expect(installationPhrase('minor').join('-')).toBe('1-2-b3-4-5-b3-1')
})
