// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { HIGHEST_MIDI, isInRange, LOWEST_MIDI, spellingsForMidi } from '../core/fretboard'
import { START_NOTES } from '../core/generator'
import { getInterval, transpose, type Direction, type IntervalId } from '../core/interval'
import { toMidi, type Note } from '../core/note'
import { lowerMidi, registerOf, type RegisterId } from '../core/register'
import { earInterval } from './check'

/** Simplest spelling of the note this far from the start, without double accidentals; null if there is none. */
export function earTarget(start: Note, interval: IntervalId, direction: Direction): Note | null {
  const spellings = earInterval(interval) === '4A' ? (['4A', '5d'] as const) : [interval]
  const targets = spellings
    .flatMap((id) => transpose(start, id, direction) ?? [])
    .sort((a, b) => Math.abs(a.accidental) - Math.abs(b.accidental))
  return targets.find((target) => Math.abs(target.accidental) < 2 && isInRange(target)) ?? null
}

/** Fewer pitches than this would soon be known by heart. */
const MIN_STARTS = 3

/**
 * Starting notes from which all these intervals can be compared on the
 * instrument. Each interval stays in the registers wanted; if they are too far
 * apart for that, only the widest does.
 */
export function sharedStarts(
  intervals: readonly IntervalId[],
  direction: Direction,
  registers: readonly RegisterId[],
): Note[] {
  const starts = START_NOTES.filter((start) => intervals.every((id) => earTarget(start, id, direction)))
  const fits = (start: Note, id: IntervalId) =>
    registers.includes(registerOf(lowerMidi({ start, target: earTarget(start, id, direction)! })))
  const strict = starts.filter((start) => intervals.every((id) => fits(start, id)))
  if (new Set(strict.map(toMidi)).size >= MIN_STARTS) return strict
  const semitones = (id: IntervalId) => getInterval(id).semitones
  const widest = [...intervals].sort((a, b) => semitones(b) - semitones(a))[0]!
  return starts.filter((start) => fits(start, widest))
}

export interface HeardPair {
  readonly start: Note
  readonly right: Note
  readonly wrong: Note
  /** Octaves the pair was moved by, so that both intervals fit on the instrument. */
  readonly octaves: -1 | 0 | 1
}

/** The interval asked and the one mistaken for it, from the same note. For listening: spelling is not kept. */
export function mistakenPair(
  { start, interval, direction }: { readonly start: Note; readonly interval: IntervalId; readonly direction: Direction },
  chosen: IntervalId,
): HeardPair {
  const sign = direction === 'asc' ? 1 : -1
  const from = toMidi(start)
  const right = from + sign * getInterval(interval).semitones
  const wrong = from + sign * getInterval(chosen).semitones
  const octaves = wrong < LOWEST_MIDI ? 1 : wrong > HIGHEST_MIDI ? -1 : 0
  const note = (midi: number) => spellingsForMidi(midi + 12 * octaves, 1)[0]!
  return { start: note(from), right: note(right), wrong: note(wrong), octaves }
}
