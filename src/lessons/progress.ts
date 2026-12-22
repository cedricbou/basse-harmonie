// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { Direction } from '../core/interval'
import { readObject, asObject, removeKey, writeObject, type KeyValueStorage } from '../stats/storage'
import { LESSONS, stepsOf } from './lessons'
import { PASS_SCORE, QUIZ_LENGTH } from './quiz'
import type { Lesson, LessonStep } from './types'

export const LESSONS_KEY = 'basse-harmonie:lessons'
export const LESSONS_VERSION = 1

const DIRECTIONS: readonly Direction[] = ['asc', 'desc']

export interface LessonProgress {
  /** Direction last chosen in the lessons. */
  readonly direction: Direction
  /** Best quiz score of each step, by `stepKey`. Absent when never finished. */
  readonly best: Readonly<Record<string, number>>
}

export const EMPTY_LESSONS: LessonProgress = { direction: 'asc', best: {} }

export const stepKey = (lessonId: string, stepId: string, direction: Direction) =>
  `${lessonId}/${stepId}/${direction}`

/** Never throws. Unknown steps and invalid scores are dropped. */
export function loadLessons(storage: KeyValueStorage | null): LessonProgress {
  const raw = readObject(storage, LESSONS_KEY)
  if (raw?.version !== LESSONS_VERSION) return EMPTY_LESSONS
  const saved = asObject(raw.best) ?? {}
  const best: Record<string, number> = {}
  for (const lesson of LESSONS) {
    for (const step of stepsOf(lesson)) {
      for (const direction of DIRECTIONS) {
        const key = stepKey(lesson.id, step.id, direction)
        const score = saved[key]
        if (Number.isSafeInteger(score) && (score as number) >= 0 && (score as number) <= QUIZ_LENGTH) {
          best[key] = score as number
        }
      }
    }
  }
  return { direction: raw.direction === 'desc' ? 'desc' : 'asc', best }
}

/** Never throws. Returns false if nothing was saved. */
export function saveLessons(storage: KeyValueStorage | null, progress: LessonProgress): boolean {
  return writeObject(storage, LESSONS_KEY, { ...progress, version: LESSONS_VERSION })
}

export function resetLessons(storage: KeyValueStorage | null): LessonProgress {
  removeKey(storage, LESSONS_KEY)
  return EMPTY_LESSONS
}

/** Call once per finished quiz. A step stays passed after a worse score. */
export function recordQuiz(progress: LessonProgress, key: string, score: number): LessonProgress {
  return { ...progress, best: { ...progress.best, [key]: Math.max(score, progress.best[key] ?? 0) } }
}

export const isPassed = (progress: LessonProgress, key: string) => (progress.best[key] ?? 0) >= PASS_SCORE

/** Steps passed in the chosen direction. */
export function passedCount(lesson: Lesson, progress: LessonProgress): number {
  return stepsOf(lesson).filter(({ id }) => isPassed(progress, stepKey(lesson.id, id, progress.direction))).length
}

/** The step to advise: the next one not passed after `after`, or from the start. Null when all are passed. */
export function nextStep(lesson: Lesson, progress: LessonProgress, after?: string): LessonStep | null {
  const steps = stepsOf(lesson)
  const from = steps.findIndex(({ id }) => id === after) + 1
  return (
    [...steps.slice(from), ...steps.slice(0, from)].find(
      ({ id }) => !isPassed(progress, stepKey(lesson.id, id, progress.direction)),
    ) ?? null
  )
}
