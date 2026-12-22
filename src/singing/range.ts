// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/** What the user can sing, as sounding MIDI pitches, both included. */
export interface VocalRange {
  readonly low: number
  readonly high: number
}

export type VoiceId = 'low' | 'high'

/** Where to start from: each limit is then adjusted. */
export const VOICES: Record<VoiceId, { readonly label: string; readonly range: VocalRange }> = {
  low: { label: 'Voix grave', range: { low: 43, high: 62 } },
  high: { label: 'Voix aiguë', range: { low: 55, high: 74 } },
}
export const VOICE_IDS: readonly VoiceId[] = ['low', 'high']

/** Semitones. An octave plus a tone: even an octave can start from three notes. */
export const MIN_WIDTH = 14
/** C2 and C6: beyond the lowest bass and the highest soprano of a choir. */
export const LOWEST_LIMIT = 36
export const HIGHEST_LIMIT = 84

export function isVocalRange(value: unknown): value is VocalRange {
  const { low, high } = (value ?? {}) as Partial<Record<keyof VocalRange, unknown>>
  return (
    Number.isInteger(low) && Number.isInteger(high) &&
    (low as number) >= LOWEST_LIMIT && (high as number) <= HIGHEST_LIMIT && (high as number) - (low as number) >= MIN_WIDTH
  )
}

/** Null when the range would no longer do. */
export function shiftLimit(range: VocalRange, limit: keyof VocalRange, semitones: 1 | -1): VocalRange | null {
  const shifted = { ...range, [limit]: range[limit] + semitones }
  return isVocalRange(shifted) ? shifted : null
}
