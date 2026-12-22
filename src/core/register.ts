// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { HIGHEST_MIDI, LOWEST_MIDI } from './fretboard'
import type { Question } from './generator'
import { toMidi } from './note'

/** Where an interval sounds, by its LOWER note. */
export type RegisterId = 'low' | 'mid' | 'high'

export interface Register {
  readonly id: RegisterId
  /** French label. */
  readonly label: string
  /** Sounding pitches of the lower note, both included. */
  readonly lowest: number
  readonly highest: number
}

/** Every interval up to the octave fits in each of them, both ways. */
export const REGISTERS: readonly Register[] = [
  { id: 'low', label: 'Grave', lowest: LOWEST_MIDI, highest: 32 },
  { id: 'mid', label: 'Médium', lowest: 33, highest: 40 },
  { id: 'high', label: 'Aigu', lowest: 41, highest: HIGHEST_MIDI },
]

export const ALL_REGISTERS: readonly RegisterId[] = REGISTERS.map(({ id }) => id)
/** Without the notes that small speakers render badly. */
export const UPPER_REGISTERS: readonly RegisterId[] = ['mid', 'high']

export function getRegister(id: RegisterId): Register {
  return REGISTERS.find((register) => register.id === id)!
}

/** Register of an interval whose lower note is `midi`. */
export function registerOf(midi: number): RegisterId {
  return REGISTERS.find(({ highest }) => midi <= highest)?.id ?? 'high'
}

export function lowerMidi({ start, target }: Pick<Question, 'start' | 'target'>): number {
  return Math.min(toMidi(start), toMidi(target))
}
