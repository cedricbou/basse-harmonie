// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { HIGHEST_MIDI, isInRange, LOWEST_MIDI, spellingsForMidi } from './fretboard'
import { transpose, type Direction, type IntervalId } from './interval'
import type { LevelId } from './levels'
import type { Note } from './note'

/** Returns a number in [0, 1), like Math.random. */
export type Rng = () => number

export interface Question {
  readonly start: Note
  readonly interval: IntervalId
  readonly direction: Direction
  readonly target: Note
}

const AWKWARD_STARTS: ReadonlySet<string> = new Set(['E1', 'B1', 'C-1', 'F-1'])

/** Playable starts: naturals and single accidentals, without E#, B#, Cb, Fb. */
export const START_NOTES: readonly Note[] = Array.from(
  { length: HIGHEST_MIDI - LOWEST_MIDI + 1 },
  (_, i) => spellingsForMidi(LOWEST_MIDI + i, 1),
)
  .flat()
  .filter((note) => !AWKWARD_STARTS.has(`${note.letter}${note.accidental}`))

/**
 * Every playable question for one interval and direction. Only N3 allows double
 * accidentals. Never empty: the fretboard spans 32 semitones.
 */
export function questionsFor(level: LevelId, interval: IntervalId, direction: Direction): Question[] {
  return START_NOTES.flatMap((start): Question[] => {
    const target = transpose(start, interval, direction)
    if (!target || !isInRange(target)) return []
    if (level !== 'N3' && Math.abs(target.accidental) > 1) return []
    return [{ start, interval, direction, target }]
  })
}

export function pick<T>(items: readonly T[], rng: Rng): T {
  // Clamped so that an rng returning exactly 1 stays in bounds.
  return items[Math.min(Math.floor(rng() * items.length), items.length - 1)]!
}
