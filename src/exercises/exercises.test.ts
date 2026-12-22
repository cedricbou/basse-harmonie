// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import { noteToPositions, positionToMidi } from '../core/fretboard'
import { transpose, type Direction, type IntervalId } from '../core/interval'
import { toMidi } from '../core/note'
import { n } from '../core/testUtils'
import type { Question } from '../core/generator'
import { createRng } from '../session'
import {
  CHAPTERS,
  checkAnswer,
  COMFORTABLE_REACH,
  earChoices,
  earInterval,
  EXERCISES,
  generateExerciseQuestion,
  getExercise,
  isSameQuestion,
  LOWEST_EAR_MIDI,
  pickStartPosition,
  staffChoices,
  type Card,
  type ExerciseQuestion,
} from '.'

function question(start: string, interval: IntervalId, direction: Direction = 'asc'): Question {
  return { start: n(start), interval, direction, target: transpose(n(start), interval, direction)! }
}
const spelling = (q: Question): ExerciseQuestion => ({ id: 'q', exercise: 'spelling', question: q })
const staff = (q: Question): ExerciseQuestion => ({ id: 'q', exercise: 'staff', question: q })
const fretboard = (q: Question): ExerciseQuestion => ({
  id: 'q',
  exercise: 'fretboard',
  question: q,
  startPosition: noteToPositions(q.start)[0]!,
})

const RIGHT = { correct: true, enharmonicOnly: false, octaveOnly: false }
const WRONG = { correct: false, enharmonicOnly: false, octaveOnly: false }

test('registry', () => {
  expect(CHAPTERS.map((c) => c.id)).toEqual(['intervals'])
  expect(EXERCISES.map((e) => e.title)).toEqual([
    'Orthographe mentale',
    'Lecture clé de fa',
    'GPS manche',
    'À l’oreille',
  ])
  expect(getExercise('staff').id).toBe('staff')
})

describe('checkAnswer', () => {
  it('spelling: needs the exact spelling', () => {
    const q = spelling(question('C2', '3m'))
    expect(checkAnswer(q, { exercise: 'spelling', letter: 'E', accidental: -1 })).toEqual(RIGHT)
    expect(checkAnswer(q, { exercise: 'spelling', letter: 'D', accidental: 1 })).toEqual({
      ...WRONG,
      enharmonicOnly: true,
    })
    expect(checkAnswer(q, { exercise: 'spelling', letter: 'E', accidental: 0 })).toEqual(WRONG)
  })

  it('spelling: enharmonics across the octave boundary', () => {
    // G#1 + 3M = B#1, which sounds like C2.
    const q = spelling(question('G#1', '3M'))
    expect(
      checkAnswer(q, { exercise: 'spelling', letter: 'C', accidental: 0 }).enharmonicOnly,
    ).toBe(true)
  })

  it('staff: 4A is not 5d', () => {
    const q = staff(question('C2', '4A'))
    expect(checkAnswer(q, { exercise: 'staff', interval: '4A' })).toEqual(RIGHT)
    expect(checkAnswer(q, { exercise: 'staff', interval: '5d' })).toEqual({
      ...WRONG,
      enharmonicOnly: true,
    })
    expect(checkAnswer(q, { exercise: 'staff', interval: '5J' })).toEqual(WRONG)
  })

  it('fretboard: any position with the exact pitch', () => {
    const q = fretboard(question('C2', '5J'))
    const positions = noteToPositions(n('G2'))
    expect(positions.length).toBeGreaterThan(1)
    for (const position of positions) {
      expect(checkAnswer(q, { exercise: 'fretboard', position })).toEqual(RIGHT)
    }
    for (const octave of ['G1', 'G3']) {
      const position = noteToPositions(n(octave))[0]!
      expect(checkAnswer(q, { exercise: 'fretboard', position })).toEqual({
        ...WRONG,
        octaveOnly: true,
      })
    }
    const position = noteToPositions(n('A2'))[0]!
    expect(checkAnswer(q, { exercise: 'fretboard', position })).toEqual(WRONG)
  })

  it('rejects an answer to another exercise', () => {
    expect(() =>
      checkAnswer(staff(question('C2', '3M')), { exercise: 'spelling', letter: 'E', accidental: 0 }),
    ).toThrow()
  })
})

test('ear: the tritone is one answer, accepted for both spellings', () => {
  for (const interval of ['4A', '5d'] as const) {
    const q: ExerciseQuestion = { id: 'q', exercise: 'ear', question: question('C2', interval) }
    expect(checkAnswer(q, { exercise: 'ear', interval: '4A' })).toEqual(RIGHT)
    expect(checkAnswer(q, { exercise: 'ear', interval: '5J' })).toEqual(WRONG)
  }
  expect(earChoices('N1')).toEqual(['3m', '3M', '5J', '8ve'])
  expect(earChoices('N3')).toHaveLength(12)
  expect(earChoices('N3')).not.toContain('5d')
})

test('staffChoices follows the level, in size order', () => {
  expect(staffChoices('N1')).toEqual(['3m', '3M', '5J', '8ve'])
  expect(staffChoices('N2')).toEqual(['3m', '3M', '4J', '5J', '7m', '7M', '8ve'])
  expect(staffChoices('N3')).toHaveLength(13)
})

describe('generation', () => {
  const card = (exercise: Card['exercise'], interval: IntervalId, start: string | null, direction: Direction = 'asc') =>
    ({ exercise, interval, direction, start: start === null ? null : n(`${start}1`) }) satisfies Card
  const draw = (c: Card, count = 300) => {
    const rng = createRng(1)
    return Array.from({ length: count }, (_, i) => generateExerciseQuestion({ id: `q${i}`, card: c, rng }))
  }

  it('asks the card, in every octave that fits', () => {
    const questions = draw(card('spelling', '3m', 'Eb', 'desc'))
    for (const { exercise, question: q } of questions) {
      expect(exercise).toBe('spelling')
      expect(q).toMatchObject({ interval: '3m', direction: 'desc', start: { letter: 'E', accidental: -1 } })
      expect(q.target).toEqual(transpose(q.start, '3m', 'desc'))
      expect(noteToPositions(q.target)).not.toEqual([])
    }
    expect(new Set(questions.map((q) => q.question.start.octave))).toEqual(new Set([1, 2, 3]))
  })

  it('by ear: every start, nothing below A1, no double accidentals', () => {
    for (const interval of earChoices('N3')) {
      for (const direction of ['asc', 'desc'] as const) {
        const questions = draw(card('ear', interval, null, direction))
        for (const { question: q } of questions) {
          expect(Math.min(toMidi(q.start), toMidi(q.target))).toBeGreaterThanOrEqual(LOWEST_EAR_MIDI)
          expect(Math.abs(q.target.accidental)).toBeLessThan(2)
          expect(earInterval(q.interval)).toBe(interval)
          expect(q.direction).toBe(direction)
        }
        expect(new Set(questions.map((q) => toMidi(q.question.start))).size).toBeGreaterThan(8)
      }
    }
    const tritones = draw(card('ear', '4A', null))
    expect(new Set(tritones.map((q) => q.question.interval))).toEqual(new Set(['4A', '5d']))
  })

  it('starts on a position of the start note, near the target when possible', () => {
    for (const interval of staffChoices('N3')) {
      for (const direction of ['asc', 'desc'] as const) {
        for (const q of draw(card('fretboard', interval, 'G', direction), 60)) {
          if (q.exercise !== 'fretboard') throw new Error('wrong exercise')
          const { start, target } = q.question
          expect(positionToMidi(q.startPosition)).toBe(toMidi(start))
          const reach = (fret: number) =>
            Math.min(...noteToPositions(target).map((p) => Math.abs(p.fret - fret)))
          const best = Math.min(...noteToPositions(start).map((p) => reach(p.fret)))
          if (best <= COMFORTABLE_REACH) {
            expect(reach(q.startPosition.fret)).toBeLessThanOrEqual(COMFORTABLE_REACH)
          }
        }
      }
    }
  })

  it('uses every comfortable position', () => {
    const rng = createRng(2)
    const q = question('C2', '3M')
    const seen = new Set(Array.from({ length: 200 }, () => pickStartPosition(q, rng).string))
    expect(seen.size).toBeGreaterThan(1)
  })

  it.each([0, 0.5, 1])('avoids the previous question, even with a stuck rng (%d)', (v) => {
    const options = { id: 'q', card: card('ear', '3m', null), rng: () => v }
    const first = generateExerciseQuestion(options).question
    const second = generateExerciseQuestion({ ...options, previous: first }).question
    expect(isSameQuestion(first, second)).toBe(false)
    // G#1 is the only start for a rising octave: better the same question than none.
    const only = { id: 'q', card: card('spelling', '8ve', 'G#'), rng: () => v }
    const same = generateExerciseQuestion(only).question
    expect(generateExerciseQuestion({ ...only, previous: same }).question).toEqual(same)
  })
})
