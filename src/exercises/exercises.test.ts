// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import { noteToPositions, positionToMidi } from '../core/fretboard'
import { transpose, type Direction, type IntervalId } from '../core/interval'
import { toMidi } from '../core/note'
import { ALL_REGISTERS, lowerMidi, registerOf, REGISTERS, UPPER_REGISTERS } from '../core/register'
import { n } from '../core/testUtils'
import type { Question } from '../core/generator'
import { createRng } from '../session'
import {
  CHAPTERS,
  checkAnswer,
  COMFORTABLE_REACH,
  earChoices,
  earTarget,
  earInterval,
  EXERCISES,
  generateExerciseQuestion,
  getExercise,
  isSameQuestion,
  mistakenPair,
  pickStartPosition,
  questionsForCard,
  sharedStarts,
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

  it('by ear: every start in the wanted registers, no double accidentals', () => {
    for (const interval of earChoices('N3')) {
      for (const direction of ['asc', 'desc'] as const) {
        const questions = draw(card('ear', interval, null, direction))
        for (const { question: q } of questions) {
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

describe('registers', () => {
  const rng = createRng(3)

  it('cover the instrument without overlap', () => {
    expect(REGISTERS.map(({ lowest, highest }) => [lowest, highest])).toEqual([[23, 32], [33, 40], [41, 55]])
    expect([23, 32, 33, 40, 41, 55].map(registerOf)).toEqual(['low', 'low', 'mid', 'mid', 'high', 'high'])
    expect(lowerMidi(question('C2', '3m', 'desc'))).toBe(33)
  })

  it('all hold several questions for every interval and direction', () => {
    for (const interval of earChoices('N3')) {
      for (const direction of ['asc', 'desc'] as const) {
        const found = questionsForCard({ exercise: 'ear', interval, direction, start: null })
        for (const id of ALL_REGISTERS) {
          const lowers = found.map(lowerMidi).filter((midi) => registerOf(midi) === id)
          expect(new Set(lowers).size, `${interval} ${direction} ${id}`).toBeGreaterThanOrEqual(3)
        }
      }
    }
  })

  it.each([
    [ALL_REGISTERS, 2000],
    [UPPER_REGISTERS, 2000],
    [['low'], 50],
  ] as const)('are drawn evenly for every interval: %j', (registers, count) => {
    for (const interval of ['2m', '4A', '8ve'] as const) {
      for (const direction of ['asc', 'desc'] as const) {
        const card = { exercise: 'ear', interval, direction, start: null } as const
        const seen = Array.from({ length: count }, () =>
          registerOf(lowerMidi(generateExerciseQuestion({ id: 'q', card, rng, registers }).question)),
        )
        for (const id of ALL_REGISTERS) {
          const share = seen.filter((other) => other === id).length / count
          const expected = (registers as readonly string[]).includes(id) ? 1 / registers.length : 0
          expect(Math.abs(share - expected)).toBeLessThan(0.05)
        }
      }
    }
  })
})

describe('listening', () => {
  it('compares any two intervals from a shared start, on the instrument', () => {
    const all = earChoices('N3')
    for (const direction of ['asc', 'desc'] as const) {
      for (const register of ALL_REGISTERS) {
        for (const pair of all.flatMap((a) => all.map((b) => [a, b] as const))) {
          const starts = sharedStarts(pair, direction, [register])
          expect(new Set(starts.map(toMidi)).size).toBeGreaterThanOrEqual(3)
          for (const start of starts) {
            const lowers = pair.map((id) => lowerMidi({ start, target: earTarget(start, id, direction)! }))
            // The widest interval gives the register; a narrower one going down may end above it.
            expect(registerOf(Math.min(...lowers))).toBe(register)
          }
        }
      }
    }
    // Neighbours always fit both.
    const starts = sharedStarts(['7M', '8ve'], 'desc', ['low'])
    expect(starts.every((start) => registerOf(lowerMidi({ start, target: earTarget(start, '7M', 'desc')! })) === 'low')).toBe(true)
  })

  it('spells the tritone without double accidentals', () => {
    expect(earTarget(n('C2'), '4A', 'asc')).toEqual(n('F#2'))
    expect(earTarget(n('F#2'), '4A', 'asc')).toEqual(n('C3'))
    expect(earTarget(n('G#1'), '4A', 'asc')).toEqual(n('D2'))
    expect(earTarget(n('B0'), '2m', 'desc')).toBeNull()
  })

  it('replays a mistake from the same start, moved by an octave if need be', () => {
    const midi = ({ start, right, wrong, octaves }: ReturnType<typeof mistakenPair>) =>
      [toMidi(start), toMidi(right), toMidi(wrong), octaves]
    expect(midi(mistakenPair(question('C2', '5J'), '8ve'))).toEqual([36, 43, 48, 0])
    expect(midi(mistakenPair(question('C1', '2m', 'desc'), '8ve'))).toEqual([36, 35, 24, 1])
    expect(midi(mistakenPair(question('F3', '2m'), '8ve'))).toEqual([41, 42, 53, -1])
    for (const direction of ['asc', 'desc'] as const) {
      for (const asked of earChoices('N3')) {
        for (const q of questionsForCard({ exercise: 'ear', interval: asked, direction, start: null })) {
          for (const chosen of earChoices('N3')) {
            const [start, right, wrong] = midi(mistakenPair(q, chosen))
            expect(Math.min(start!, right!, wrong!)).toBeGreaterThanOrEqual(23)
            expect(Math.max(start!, right!, wrong!)).toBeLessThanOrEqual(55)
          }
        }
      }
    }
  })
})
