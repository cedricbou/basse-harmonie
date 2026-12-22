// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { positionToMidi } from '../core/fretboard'
import { getInterval, type IntervalId } from '../core/interval'
import { LEVEL_INTERVALS, type LevelId } from '../core/levels'
import { pitchClass, toMidi } from '../core/note'
import type { Answer, CheckResult, ExerciseQuestion } from './types'

/** Throws if the answer belongs to another exercise than the question. */
export function checkAnswer(question: ExerciseQuestion, answer: Answer): CheckResult {
  if (question.exercise !== answer.exercise) {
    throw new Error(`Answer for "${answer.exercise}" given to a "${question.exercise}" question`)
  }
  const { target, interval } = question.question
  let correct: boolean
  let enharmonicOnly = false
  let octaveOnly = false

  switch (answer.exercise) {
    case 'spelling': {
      const { letter, accidental } = answer
      correct = letter === target.letter && accidental === target.accidental
      enharmonicOnly =
        !correct && pitchClass({ letter, accidental, octave: target.octave }) === pitchClass(target)
      break
    }
    case 'staff':
      correct = answer.interval === interval
      enharmonicOnly =
        !correct && getInterval(answer.interval).semitones === getInterval(interval).semitones
      break
    case 'ear':
      correct = earInterval(answer.interval) === earInterval(interval)
      break
    case 'fretboard': {
      const distance = positionToMidi(answer.position) - toMidi(target)
      correct = distance === 0
      octaveOnly = !correct && distance % 12 === 0
      break
    }
  }
  return { correct, enharmonicOnly, octaveOnly }
}

/** The interval as heard: 4A and 5d become one, the tritone. */
export function earInterval(id: IntervalId): IntervalId {
  return id === '5d' ? '4A' : id
}

/** Choices offered by the ear exercise, from smallest to largest interval. */
export function earChoices(level: LevelId): readonly IntervalId[] {
  return staffChoices(level).filter((id) => id === earInterval(id))
}

/** Choices offered by the staff exercise, from smallest to largest interval. */
export function staffChoices(level: LevelId): readonly IntervalId[] {
  return [...LEVEL_INTERVALS[level]].sort(
    (a, b) =>
      getInterval(a).semitones - getInterval(b).semitones ||
      getInterval(a).degree - getInterval(b).degree,
  )
}
