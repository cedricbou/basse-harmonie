// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { ExerciseId } from '../exercises'

/** Days before the next review, for boxes 1 to 5. Box 0: missed, due the same day. */
export const BOX_DAYS = [1, 3, 7, 16, 35] as const
export const LAST_BOX = BOX_DAYS.length
/** Reached after successes on four different days, spread over 11 days at least. */
export const ACQUIRED_BOX = 4

/** An answer below this many ms is fast: known, not worked out. */
export const FAST_MS: Readonly<Record<ExerciseId, number>> = {
  spelling: 5000,
  staff: 5000,
  fretboard: 6000,
  ear: 5000,
}

export interface CardState {
  /** 0 to LAST_BOX. */
  readonly box: number
  /** Local day of the next review, see `localDay`. */
  readonly due: number
}

/** By `cardKey`. A card never asked is absent. */
export type Cards = Readonly<Record<string, CardState>>

export type CardStatus = 'new' | 'learning' | 'acquired'

export function cardStatus(state: CardState | undefined): CardStatus {
  if (!state) return 'new'
  return state.box >= ACQUIRED_BOX ? 'acquired' : 'learning'
}

/** False for a new card. */
export function isDue(state: CardState | undefined, today: number): boolean {
  if (!state) return false
  // Further away than its box allows: the clock was wrong. One day is only travel.
  const latest = today + (BOX_DAYS[state.box - 1] ?? 0) + 1
  return state.due <= today || state.due > latest
}

/** False when the time is unknown (null). */
export function isFast(exercise: ExerciseId, elapsedMs: number | null): boolean {
  return elapsedMs !== null && elapsedMs < FAST_MS[exercise]
}

/** State after an answer. A right answer before the due day changes nothing: no cramming. */
export function review(
  state: CardState | undefined,
  answer: { readonly correct: boolean; readonly fast: boolean },
  today: number,
): CardState {
  if (!answer.correct) return { box: 0, due: today }
  if (state && !isDue(state, today)) return state
  const box = Math.min(Math.max((state?.box ?? 0) + (answer.fast ? 1 : 0), 1), LAST_BOX)
  return { box, due: today + BOX_DAYS[box - 1]! }
}
