// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { diatonicIndex, fromDiatonicIndex, isAccidental, toMidi, type Note } from './note'

export type IntervalId =
  | '2m' | '2M' | '3m' | '3M' | '4J' | '4A' | '5d' | '5J' | '6m' | '6M' | '7m' | '7M' | '8ve'

export type Direction = 'asc' | 'desc'

export interface Interval {
  readonly id: IntervalId
  /** Traditional 1-based degree: a third is 3, i.e. two letters apart. */
  readonly degree: number
  readonly semitones: number
  /** French short label. */
  readonly label: string
  /** French full name. */
  readonly name: string
}

/** All supported intervals, from smallest to largest (4A before 5d). */
export const INTERVALS: readonly Interval[] = [
  { id: '2m', degree: 2, semitones: 1, label: '2m', name: 'seconde mineure' },
  { id: '2M', degree: 2, semitones: 2, label: '2M', name: 'seconde majeure' },
  { id: '3m', degree: 3, semitones: 3, label: '3m', name: 'tierce mineure' },
  { id: '3M', degree: 3, semitones: 4, label: '3M', name: 'tierce majeure' },
  { id: '4J', degree: 4, semitones: 5, label: '4J', name: 'quarte juste' },
  { id: '4A', degree: 4, semitones: 6, label: '4A', name: 'quarte augmentée' },
  { id: '5d', degree: 5, semitones: 6, label: '5d', name: 'quinte diminuée' },
  { id: '5J', degree: 5, semitones: 7, label: '5J', name: 'quinte juste' },
  { id: '6m', degree: 6, semitones: 8, label: '6m', name: 'sixte mineure' },
  { id: '6M', degree: 6, semitones: 9, label: '6M', name: 'sixte majeure' },
  { id: '7m', degree: 7, semitones: 10, label: '7m', name: 'septième mineure' },
  { id: '7M', degree: 7, semitones: 11, label: '7M', name: 'septième majeure' },
  { id: '8ve', degree: 8, semitones: 12, label: '8ve', name: 'octave juste' },
]

const INTERVAL_BY_ID = Object.fromEntries(
  INTERVALS.map((interval) => [interval.id, interval]),
) as Record<IntervalId, Interval>

export function getInterval(id: IntervalId): Interval {
  return INTERVAL_BY_ID[id]
}

/**
 * Moves the letter by the interval's degree, then picks the accidental that
 * gives the exact number of semitones.
 *
 * Returns null when the correct spelling needs more than a double accidental
 * (e.g. D## + 3M = F###). The result is never respelled enharmonically.
 */
export function transpose(note: Note, intervalId: IntervalId, direction: Direction): Note | null {
  const { degree, semitones } = INTERVAL_BY_ID[intervalId]
  const sign = direction === 'asc' ? 1 : -1
  const natural: Note = {
    ...fromDiatonicIndex(diatonicIndex(note) + sign * (degree - 1)),
    accidental: 0,
  }
  const accidental = toMidi(note) + sign * semitones - toMidi(natural)
  return isAccidental(accidental) ? { ...natural, accidental } : null
}

export interface IdentifiedInterval {
  readonly interval: IntervalId
  readonly direction: Direction
}

/**
 * Names the interval going from `from` to `to`, based on spelling: C-F# is a
 * 4A, C-Gb a 5d. The direction comes from the staff positions, not from MIDI.
 * Returns null for anything outside the table (unisons, C-D#, compounds...).
 */
export function identifyInterval(from: Note, to: Note): IdentifiedInterval | null {
  const steps = diatonicIndex(to) - diatonicIndex(from)
  if (steps === 0) return null
  const sign = steps > 0 ? 1 : -1
  const degree = Math.abs(steps) + 1
  // Stays signed: B#3 -> Cb4 climbs the staff but drops in pitch, so no match.
  const semitones = sign * (toMidi(to) - toMidi(from))
  const found = INTERVALS.find((i) => i.degree === degree && i.semitones === semitones)
  return found ? { interval: found.id, direction: sign > 0 ? 'asc' : 'desc' } : null
}
