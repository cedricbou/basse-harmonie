// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { questionsFor, type Question } from '../core/generator'
import type { Direction } from '../core/interval'
import { directionsFor, LEVEL_INTERVALS, type DirectionSetting, type LevelId } from '../core/levels'
import { earChoices, earInterval, EXERCISES, type Card, type ExerciseId, type ExerciseQuestion } from '../exercises'

const SIGNS: Record<number, string> = { [-1]: 'b', 0: '', 1: '#' }

/** Stable identifier, also used in storage: "spelling/3m/asc/Eb", "ear/3m/asc". */
export function cardKey({ exercise, interval, direction, start }: Card): string {
  const key = `${exercise}/${interval}/${direction}`
  return start ? `${key}/${start.letter}${SIGNS[start.accidental]}` : key
}

function toCard(exercise: ExerciseId, { interval, direction, start }: Question): Card {
  return exercise === 'ear'
    ? { exercise, interval: earInterval(interval), direction, start: null }
    : { exercise, interval, direction, start: { letter: start.letter, accidental: start.accidental } }
}

/** The card asked by a question. */
export function cardOf({ exercise, question }: ExerciseQuestion): Card {
  return toCard(exercise, question)
}

const pools = new Map<string, readonly Card[]>()

/** Computed once: screens ask for it on every render. */
function exercisePool(level: LevelId, way: Direction, exercise: ExerciseId): readonly Card[] {
  const id = `${level}/${way}/${exercise}`
  let pool = pools.get(id)
  if (!pool) {
    const intervals = exercise === 'ear' ? earChoices(level) : LEVEL_INTERVALS[level]
    const cards = intervals.flatMap((interval) =>
      questionsFor(level, interval, way).map((question) => toCard(exercise, question)),
    )
    // The same start in several octaves is a single card.
    pool = [...new Map(cards.map((card) => [cardKey(card), card])).values()]
    pools.set(id, pool)
  }
  return pool
}

/** Every card of a level and direction, each asked by at least one valid question. */
export function cardPool(
  level: LevelId,
  direction: DirectionSetting,
  exercises: readonly ExerciseId[] = EXERCISES.map(({ id }) => id),
): Card[] {
  return exercises.flatMap((exercise) =>
    directionsFor(direction).flatMap((way) => exercisePool(level, way, exercise)),
  )
}
