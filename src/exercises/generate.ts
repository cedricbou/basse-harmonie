// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { noteToPositions, type Position } from '../core/fretboard'
import { pick, questionsFor, type Question, type Rng } from '../core/generator'
import { INTERVALS } from '../core/interval'
import { isSameSpelling } from '../core/note'
import { ALL_REGISTERS, lowerMidi, registerOf, type RegisterId } from '../core/register'
import { earInterval } from './check'
import type { Card, ExerciseQuestion } from './types'

/** Largest fret distance considered comfortable between start and target. */
export const COMFORTABLE_REACH = 5

export interface CardQuestionOptions {
  readonly id: string
  readonly card: Card
  readonly rng: Rng
  /** By ear: one is drawn first, evenly, whatever the interval. Default: all of them. */
  readonly registers?: readonly RegisterId[]
  /** Question just asked: not returned again if the card allows another. */
  readonly previous?: Question
}

export function isSameQuestion(a: Question, b: Question): boolean {
  return (
    a.interval === b.interval && a.direction === b.direction && isSameSpelling(a.start, b.start)
  )
}

/**
 * Every question asking this card. Its start settles the accidentals, so the
 * level only matters when choosing the card (see `cardPool`).
 */
export function questionsForCard({ exercise, interval, direction, start }: Card): Question[] {
  if (exercise === 'ear') {
    return INTERVALS.filter(({ id }) => earInterval(id) === interval).flatMap(({ id }) =>
      questionsFor('N2', id, direction),
    )
  }
  return questionsFor('N3', interval, direction).filter(
    (q) => q.start.letter === start?.letter && q.start.accidental === start.accidental,
  )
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

/** Asks a card, in a randomly drawn octave and position. */
export function generateExerciseQuestion({
  id,
  card,
  rng,
  registers = ALL_REGISTERS,
  previous,
}: CardQuestionOptions): ExerciseQuestion {
  const { exercise } = card
  let all = questionsForCard(card)
  if (exercise === 'ear') {
    // Drawing among all the notes would favour some registers, and not the same ones for each interval.
    const register = pick(registers, rng)
    all = all.filter((question) => registerOf(lowerMidi(question)) === register)
  }
  const others = previous ? all.filter((question) => !isSameQuestion(previous, question)) : all
  const question = pick(others.length > 0 ? others : all, rng)
  return exercise === 'fretboard'
    ? { id, exercise, question, startPosition: pickStartPosition(question, rng) }
    : { id, exercise, question }
}
