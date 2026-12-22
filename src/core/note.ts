// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/**
 * Notes are modelled by spelling, never by MIDI number alone.
 * Every note handled by the engine is at SOUNDING pitch; see `toWritten`.
 */
export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B'
export type Accidental = -2 | -1 | 0 | 1 | 2

export interface Note {
  readonly letter: Letter
  readonly accidental: Accidental
  /**
   * Scientific octave of the LETTER, before the accidental is applied:
   * C4 = 60, B#3 = 60, Cb4 = 59.
   */
  readonly octave: number
}

export type Notation = 'anglo' | 'solfege'

export const LETTERS: readonly Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
export const ACCIDENTALS: readonly Accidental[] = [-2, -1, 0, 1, 2]

const LETTER_SEMITONES: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

const SOLFEGE_NAMES: Record<Letter, string> = {
  C: 'Do',
  D: 'Ré',
  E: 'Mi',
  F: 'Fa',
  G: 'Sol',
  A: 'La',
  B: 'Si',
}

/**
 * Doubles are written as two simple signs: the dedicated glyphs (U+1D12A,
 * U+1D12B) are missing from many system fonts.
 */
const ACCIDENTAL_SYMBOLS: Record<Accidental, string> = {
  [-2]: '♭♭',
  [-1]: '♭',
  0: '',
  1: '♯',
  2: '♯♯',
}

const ASCII_ACCIDENTALS: Record<string, Accidental> = { bb: -2, b: -1, '': 0, '#': 1, '##': 2 }

export function isAccidental(value: number): value is Accidental {
  return Number.isInteger(value) && value >= -2 && value <= 2
}

export function toMidi(note: Note): number {
  return 12 * (note.octave + 1) + LETTER_SEMITONES[note.letter] + note.accidental
}

/** Position on the staff, ignoring accidentals: C0 = 0, D0 = 1, C1 = 7... */
export function diatonicIndex(note: Pick<Note, 'letter' | 'octave'>): number {
  return note.octave * 7 + LETTERS.indexOf(note.letter)
}

/** Inverse of `diatonicIndex`. */
export function fromDiatonicIndex(index: number): Pick<Note, 'letter' | 'octave'> {
  const octave = Math.floor(index / 7)
  return { letter: LETTERS[index - octave * 7]!, octave }
}

/** Pitch class, 0 (C) to 11 (B). */
export function pitchClass(note: Note): number {
  return ((toMidi(note) % 12) + 12) % 12
}

export function isSameSpelling(a: Note, b: Note): boolean {
  return a.letter === b.letter && a.accidental === b.accidental && a.octave === b.octave
}

/** True when both notes sound the same, whatever their spelling. */
export function isEnharmonic(a: Note, b: Note): boolean {
  return toMidi(a) === toMidi(b)
}

/** Display name, e.g. "E♭" / "Mi♭", or "E♭3" / "Mi♭3" with `withOctave`. */
export function formatNote(
  note: Note,
  notation: Notation = 'anglo',
  options: { withOctave?: boolean } = {},
): string {
  const name = notation === 'solfege' ? SOLFEGE_NAMES[note.letter] : note.letter
  const octave = options.withOctave ? String(note.octave) : ''
  return name + ACCIDENTAL_SYMBOLS[note.accidental] + octave
}

/** Parses ASCII such as "C4", "Eb3", "F##2", "Bbb-1". Null if malformed. */
export function parseNote(text: string): Note | null {
  const match = /^([A-G])(bb|b|##|#|)(-?\d+)$/.exec(text)
  if (!match) return null
  return {
    letter: match[1] as Letter,
    accidental: ASCII_ACCIDENTALS[match[2]!]!,
    octave: Number(match[3]),
  }
}

/**
 * Bass music is written one octave above its sounding pitch.
 * For staff display ONLY: never feed the result back into the engine.
 */
export function toWritten(note: Note): Note {
  return { ...note, octave: note.octave + 1 }
}
