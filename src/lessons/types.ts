// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { IntervalId } from '../core/interval'
import type { LevelId } from '../core/levels'
import type { RegisterId } from '../core/register'

/** Listen to a few intervals, compare them, then a quiz. */
export interface LessonStep {
  /** Unique within the lesson. Used in storage: never reuse or rename one. */
  readonly id: string
  /** French title. */
  readonly title: string
  /** The only choices of the quiz, smallest first. 4A stands for the tritone. */
  readonly intervals: readonly IntervalId[]
  /** Where the examples and the questions are drawn. */
  readonly registers: readonly RegisterId[]
}

export interface LessonPart {
  readonly level: LevelId
  readonly steps: readonly LessonStep[]
}

export interface IntervalsByEarLesson {
  readonly kind: 'intervals-by-ear'
  /** Used in storage, like the ids of the steps. */
  readonly id: string
  readonly title: string
  readonly description: string
  readonly parts: readonly LessonPart[]
}

/** Another kind of lesson adds its own shape here; `kind` then selects its screens. */
export type Lesson = IntervalsByEarLesson
