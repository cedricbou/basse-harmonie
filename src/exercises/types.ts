// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { Position } from '../core/fretboard'
import type { Question } from '../core/generator'
import type { Direction, IntervalId } from '../core/interval'
import type { Accidental, Letter, Note } from '../core/note'

export type ExerciseId = 'spelling' | 'staff' | 'fretboard' | 'ear'

export interface ExerciseMeta {
  readonly id: ExerciseId
  /** French title. */
  readonly title: string
  /** French one-line description. */
  readonly description: string
}

export interface Chapter {
  readonly id: string
  /** French title. */
  readonly title: string
  readonly exercises: readonly ExerciseMeta[]
}

/** What is learnt and reviewed. Octave and position change each time it is asked. */
export interface Card {
  readonly exercise: ExerciseId
  /** By ear, 4A also stands for 5d: they sound the same. */
  readonly interval: IntervalId
  readonly direction: Direction
  /** Null by ear, where the spelling is inaudible. */
  readonly start: Pick<Note, 'letter' | 'accidental'> | null
}

interface BaseQuestion {
  /** Unique within a session. */
  readonly id: string
  readonly question: Question
}

export interface SpellingQuestion extends BaseQuestion {
  readonly exercise: 'spelling'
}

export interface StaffQuestion extends BaseQuestion {
  readonly exercise: 'staff'
}

export interface FretboardQuestion extends BaseQuestion {
  readonly exercise: 'fretboard'
  /** The position to light up, among those playing the start note. */
  readonly startPosition: Position
}

export interface EarQuestion extends BaseQuestion {
  readonly exercise: 'ear'
}

export type ExerciseQuestion = SpellingQuestion | StaffQuestion | FretboardQuestion | EarQuestion

export type Answer =
  | { readonly exercise: 'spelling'; readonly letter: Letter; readonly accidental: Accidental }
  | { readonly exercise: 'staff'; readonly interval: IntervalId }
  /** 4A and 5d are the same answer. */
  | { readonly exercise: 'ear'; readonly interval: IntervalId }
  | { readonly exercise: 'fretboard'; readonly position: Position }

export interface CheckResult {
  readonly correct: boolean
  /** Wrong, but sounds right: other spelling, or 4A mistaken for 5d. */
  readonly enharmonicOnly: boolean
  /** Fretboard only. Wrong, but the right note in another octave. */
  readonly octaveOnly: boolean
}
