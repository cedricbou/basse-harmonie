// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { ACCIDENTALS, LETTERS, toMidi, type Note } from './note'

/**
 * Standard string numbering, from the highest to the lowest string:
 * 1 = G, 2 = D, 3 = A, 4 = E, 5 = low B.
 */
export type StringNumber = 1 | 2 | 3 | 4 | 5

export interface Position {
  readonly string: StringNumber
  /** 0 (open string) to 12. */
  readonly fret: number
}

export const STRING_NUMBERS: readonly StringNumber[] = [1, 2, 3, 4, 5]
export const FRET_COUNT = 12

/** Open strings at SOUNDING pitch (B0 E1 A1 D2 G2). */
export const OPEN_STRINGS: Record<StringNumber, Note> = {
  1: { letter: 'G', accidental: 0, octave: 2 },
  2: { letter: 'D', accidental: 0, octave: 2 },
  3: { letter: 'A', accidental: 0, octave: 1 },
  4: { letter: 'E', accidental: 0, octave: 1 },
  5: { letter: 'B', accidental: 0, octave: 0 },
}

/** Sounding range: B0 (23) to G3 (55), written B1 to G4. */
export const LOWEST_MIDI = toMidi(OPEN_STRINGS[5])
export const HIGHEST_MIDI = toMidi(OPEN_STRINGS[1]) + FRET_COUNT

export function positionToMidi(position: Position): number {
  return toMidi(OPEN_STRINGS[position.string]) + position.fret
}

/** Every position playing this pitch, from string 1 to 5. Empty if none. */
export function midiToPositions(midi: number): Position[] {
  return STRING_NUMBERS.map((string) => ({
    string,
    fret: midi - toMidi(OPEN_STRINGS[string]),
  })).filter(({ fret }) => Number.isInteger(fret) && fret >= 0 && fret <= FRET_COUNT)
}

/** Every position playing this note, whatever its spelling. */
export function noteToPositions(note: Note): Position[] {
  return midiToPositions(toMidi(note))
}

export function isInRange(note: Note): boolean {
  const midi = toMidi(note)
  return midi >= LOWEST_MIDI && midi <= HIGHEST_MIDI
}

/**
 * Every spelling of a pitch, simplest first (fewest accidentals, then lowest
 * letter). `maxAccidentals` = 1 leaves out double sharps and flats.
 */
export function spellingsForMidi(midi: number, maxAccidentals: 0 | 1 | 2 = 2): Note[] {
  const octave = Math.floor(midi / 12) - 1
  return [octave - 1, octave, octave + 1]
    .flatMap((o) =>
      LETTERS.flatMap((letter) =>
        ACCIDENTALS.map((accidental): Note => ({ letter, accidental, octave: o })),
      ),
    )
    .filter((note) => toMidi(note) === midi && Math.abs(note.accidental) <= maxAccidentals)
    .sort((a, b) => Math.abs(a.accidental) - Math.abs(b.accidental))
}

export function spellingsForPosition(position: Position, maxAccidentals: 0 | 1 | 2 = 2): Note[] {
  return spellingsForMidi(positionToMidi(position), maxAccidentals)
}
