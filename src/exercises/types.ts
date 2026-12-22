import type { Position } from '../core/fretboard'
import type { Question } from '../core/generator'
import type { IntervalId } from '../core/interval'
import type { Accidental, Letter } from '../core/note'

export type ExerciseId = 'spelling' | 'staff' | 'fretboard'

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

export type ExerciseQuestion = SpellingQuestion | StaffQuestion | FretboardQuestion

export type Answer =
  | { readonly exercise: 'spelling'; readonly letter: Letter; readonly accidental: Accidental }
  | { readonly exercise: 'staff'; readonly interval: IntervalId }
  | { readonly exercise: 'fretboard'; readonly position: Position }

export interface CheckResult {
  readonly correct: boolean
  /** Wrong, but sounds right: other spelling, or 4A mistaken for 5d. */
  readonly enharmonicOnly: boolean
  /** Fretboard only. Wrong, but the right note in another octave. */
  readonly octaveOnly: boolean
}
