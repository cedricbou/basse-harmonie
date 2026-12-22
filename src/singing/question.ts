// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { degreeNote, droneNote, TONICS, type ScaleMode } from '../core/degree'
import { spellingsForMidi } from '../core/fretboard'
import { pick, type Rng } from '../core/generator'
import { transpose } from '../core/interval'
import { toMidi, type Note } from '../core/note'
import type { SingingItem } from './items'
import { LOWEST_LIMIT, type VocalRange } from './range'

export interface SingingQuestion {
  readonly item: SingingItem
  /** What the target is sung from: the start of the interval, or a tonic. */
  readonly reference: Note
  readonly target: Note
}

const AWKWARD: ReadonlySet<string> = new Set(['E1', 'B1', 'C-1', 'F-1'])

/** Spellings a question can start from. */
const startSpellings = (midi: number) =>
  spellingsForMidi(midi, 1).filter(({ letter, accidental }) => !AWKWARD.has(`${letter}${accidental}`))

const contains = ({ low, high }: VocalRange, note: Note) => toMidi(note) >= low && toMidi(note) <= high

/** The same note in every octave of the range, from the lowest. */
function octavesIn(range: VocalRange, note: Note): Note[] {
  const first = note.octave + Math.ceil((range.low - toMidi(note)) / 12)
  return [0, 1, 2, 3, 4].map((up) => ({ ...note, octave: first + up })).filter((moved) => contains(range, moved))
}

const tonicNote = (scale: ScaleMode, tonic: number) => droneNote(TONICS[scale][tonic]!, 'low')

/** The lowest tonic of the range, from which the key is settled. `tonic` is an index in `TONICS`. */
export const tonicIn = (range: VocalRange, scale: ScaleMode, tonic: number): Note =>
  octavesIn(range, tonicNote(scale, tonic))[0]!

/**
 * The tonic to hear again: the nearest under the target, or above it rather than
 * too low. Never the target itself. It is not sung: it may be out of the range.
 */
function tonicNear(target: Note, scale: ScaleMode, tonic: number): Note {
  const note = tonicNote(scale, tonic)
  const under = { ...note, octave: note.octave + Math.ceil((toMidi(target) - toMidi(note)) / 12) - 1 }
  if (toMidi(under) >= LOWEST_LIMIT) return under
  const above = { ...under, octave: under.octave + 1 }
  return toMidi(above) === toMidi(target) ? { ...above, octave: above.octave + 1 } : above
}

/** Every way to ask it with all that is sung in the range, one spelling per pitch. Never empty. */
export function questionsFor(item: SingingItem, range: VocalRange, tonic: number): SingingQuestion[] {
  if (item.kind === 'degree') {
    const { scale, degree } = item
    return octavesIn(range, degreeNote(tonicNote(scale, tonic), degree)).map((target) => ({
      item, reference: tonicNear(target, scale, tonic), target,
    }))
  }
  const { interval, direction } = item
  return Array.from({ length: range.high - range.low + 1 }, (_, i) => range.low + i).flatMap((midi) => {
    const [simplest] = startSpellings(midi)
      .flatMap((reference) => {
        const target = transpose(reference, interval, direction)
        return target && contains(range, target) ? [{ item, reference, target }] : []
      })
      .sort((a, b) => Math.abs(a.target.accidental) - Math.abs(b.target.accidental))
    return simplest ?? []
  })
}

/** Other notes than last time, as far as possible. */
export function singingQuestion(
  item: SingingItem, range: VocalRange, tonic: number, rng: Rng, last: SingingQuestion | null,
): SingingQuestion {
  const all = questionsFor(item, range, tonic)
  const others = last ? all.filter(({ reference }) => toMidi(reference) !== toMidi(last.reference)) : all
  return pick(others.length > 0 ? others : all, rng)
}
