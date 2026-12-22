import { isInRange, noteToPositions, type Position } from '../core/fretboard'
import { generateQuestion, START_NOTES, type GeneratorOptions, type Question, type Rng } from '../core/generator'
import { transpose } from '../core/interval'
import { isSameSpelling } from '../core/note'
import type { ExerciseId, ExerciseQuestion } from './types'

/** Largest fret distance considered comfortable between start and target. */
export const COMFORTABLE_REACH = 5

export interface ExerciseQuestionOptions extends GeneratorOptions {
  readonly id: string
  readonly exercise: ExerciseId
  /** Question just asked: never returned again (same start, interval and direction). */
  readonly previous?: Question
}

export function isSameQuestion(a: Question, b: Question): boolean {
  return (
    a.interval === b.interval && a.direction === b.direction && isSameSpelling(a.start, b.start)
  )
}

function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.min(Math.floor(rng() * items.length), items.length - 1)]!
}

/** Same interval and direction from another start, so that weights are respected. */
function withAnotherStart(question: Question, rng: Rng): Question {
  const { interval, direction } = question
  const others = START_NOTES.flatMap((start): Question[] => {
    const target = transpose(start, interval, direction)
    return target &&
      isInRange(target) &&
      Math.abs(target.accidental) < 2 &&
      !isSameSpelling(start, question.start)
      ? [{ start, interval, direction, target }]
      : []
  })
  return pick(others, rng)
}

/**
 * Draws one of the start's positions, among those with the target within
 * COMFORTABLE_REACH frets when there are any.
 */
export function pickStartPosition({ start, target }: Question, rng: Rng): Position {
  const all = noteToPositions(start)
  const targets = noteToPositions(target)
  const comfortable = all.filter(({ fret }) =>
    targets.some((position) => Math.abs(position.fret - fret) <= COMFORTABLE_REACH),
  )
  return pick(comfortable.length > 0 ? comfortable : all, rng)
}

export function generateExerciseQuestion(options: ExerciseQuestionOptions): ExerciseQuestion {
  const { id, exercise, previous, rng } = options
  let question = generateQuestion(options)
  if (previous && isSameQuestion(previous, question)) question = withAnotherStart(question, rng)
  return exercise === 'fretboard'
    ? { id, exercise, question, startPosition: pickStartPosition(question, rng) }
    : { id, exercise, question }
}
