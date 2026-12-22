// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import { noteToPositions } from '../core/fretboard'
import { lowerMidi, registerOf, UPPER_REGISTERS } from '../core/register'
import { earInterval, isSameQuestion, type Answer, type ExerciseQuestion } from '../exercises'
import { cardKey, cardOf, type Cards } from '../review'
import {
  countsForReview,
  createSession,
  currentResult,
  earChoicesOf,
  earSource,
  isComplete,
  sessionProgress,
  sessionReducer,
  type SessionConfig,
  type SessionState,
} from '.'

const TODAY = 20_000
const DAILY: SessionConfig = { mode: 'daily', level: 'N1', direction: 'asc', ear: true }
const FREE: SessionConfig = { mode: 'free', exercise: 'staff', level: 'N1', direction: 'asc' }
const EAR: SessionConfig = { ...FREE, exercise: 'ear' }
const EMPTY = { cards: {}, today: TODAY }

function rightAnswer(q: ExerciseQuestion): Answer {
  const { target, interval } = q.question
  switch (q.exercise) {
    case 'spelling':
      return { exercise: 'spelling', letter: target.letter, accidental: target.accidental }
    case 'staff':
      return { exercise: 'staff', interval }
    case 'ear':
      return { exercise: 'ear', interval: earInterval(interval) }
    case 'fretboard':
      return { exercise: 'fretboard', position: noteToPositions(target)[0]! }
  }
}

const create = (config: SessionConfig, seed = 1, now = 0) => createSession(config, { seed, now, ...EMPTY })
const hear = (state: SessionState) => sessionReducer(state, { type: 'heard' })
const answerRight = (state: SessionState, now = 0, cards: Cards = {}) =>
  sessionReducer(hear(state), { type: 'answer', answer: rightAnswer(state.current), now, cards, today: TODAY })
const answerWrong = (state: SessionState, now = 0) => {
  const interval = state.current.question.interval === '3m' ? '3M' : '3m'
  return sessionReducer(state, { type: 'answer', answer: { exercise: 'staff', interval }, now, ...EMPTY })
}
const next = (state: SessionState, now = 0, cards: Cards = {}) =>
  sessionReducer(state, { type: 'next', now, cards, today: TODAY })

/** Questions asked over at most `count` questions, with cards kept up to date. */
function play(config: SessionConfig, seed: number, count: number) {
  let state = create(config, seed)
  let cards: Cards = {}
  const asked: ExerciseQuestion[] = []
  while (state.status !== 'finished' && asked.length < count) {
    asked.push(state.current)
    state = answerRight(state, 0, cards)
    cards = { ...cards, [cardKey(cardOf(state.current))]: currentResult(state)!.after }
    state = next(state, 0, cards)
  }
  return { state, asked }
}

test('daily: 15 questions, following the plan', () => {
  for (let seed = 0; seed < 30; seed++) {
    const { state, asked } = play(DAILY, seed, 100)
    expect(asked).toHaveLength(15)
    expect(asked.map((q) => cardKey(cardOf(q)))).toEqual(state.plan!.map(cardKey))
    expect(new Set(asked.map((q) => q.id)).size).toBe(15)
    expect(state).toMatchObject({ status: 'finished', score: 15, total: 15 })
    expect(isComplete(state)).toBe(true)
    expect(sessionProgress(state.results)).toEqual({ progressed: 15, toReview: [] })
  }
})

test('free: one exercise, endless until finished', () => {
  const { state, asked } = play(FREE, 3, 200)
  expect(asked).toHaveLength(200)
  expect(asked.every((q) => q.exercise === 'staff')).toBe(true)
  expect(state).toMatchObject({ status: 'answering', total: null })
  const finished = sessionReducer(state, { type: 'finish' })
  expect(finished.status).toBe('finished')
  expect(isComplete(finished)).toBe(false)
})

test('never the same question twice in a row', () => {
  for (const config of [DAILY, FREE, EAR]) {
    for (let seed = 0; seed < 30; seed++) {
      const { asked } = play(config, seed, 60)
      for (let i = 1; i < asked.length; i++) {
        expect(isSameQuestion(asked[i - 1]!.question, asked[i]!.question)).toBe(false)
      }
    }
  }
})

test('same seed, same session', () => {
  expect(play(DAILY, 42, 15)).toEqual(play(DAILY, 42, 15))
  expect(play(DAILY, 42, 15)).not.toEqual(play(DAILY, 43, 15))
})

describe('response time', () => {
  const start = create(FREE, 1, 1000)
  const timeOf = (state: SessionState) => currentResult(state)!.elapsedMs

  it('is measured with the given clock', () => {
    const state = answerRight(start, 3500)
    expect(timeOf(state)).toBe(2500)
    expect(timeOf(answerRight(next(state, 10_000), 10_400))).toBe(400)
    expect(timeOf(answerRight(start, 0))).toBe(0)
  })

  it('is unknown after an interruption or a minute, and then earns no promotion', () => {
    const interrupted = sessionReducer(start, { type: 'interrupt' })
    expect(timeOf(answerRight(interrupted, 1500))).toBeNull()
    expect(timeOf(answerRight(start, 61_000))).toBe(60_000)
    expect(timeOf(answerRight(start, 61_001))).toBeNull()
    // The next question starts afresh.
    expect(timeOf(answerRight(next(answerRight(interrupted, 1500), 2000), 2500))).toBe(500)

    const cards = { [cardKey(cardOf(start.current))]: { box: 2, due: TODAY } }
    expect(currentResult(answerRight(start, 2000, cards))!.after.box).toBe(3)
    expect(currentResult(answerRight(interrupted, 2000, cards))!.after.box).toBe(2)
  })

  it('by ear, starts once the question was played', () => {
    const ear = create(EAR, 1, 1000)
    const answer = { type: 'answer', answer: rightAnswer(ear.current), now: 5000, ...EMPTY } as const
    // Not before it was heard.
    expect(sessionReducer(ear, answer)).toBe(ear)
    expect(sessionReducer(ear, { type: 'ready', now: 4000 })).toBe(ear)
    const heard = hear(ear)
    expect(timeOf(sessionReducer(heard, answer))).toBe(0)
    const ready = sessionReducer(heard, { type: 'ready', now: 4000 })
    expect(timeOf(sessionReducer(ready, answer))).toBe(1000)
    // Hearing it again does not restart the clock.
    expect(sessionReducer(ready, { type: 'ready', now: 4900 })).toBe(ready)
  })
})

describe('transitions', () => {
  const start = create(FREE)

  it('counts wrong answers without scoring them', () => {
    const state = answerWrong(start)
    expect(state).toMatchObject({ status: 'answered', score: 0 })
    expect(state.results[0]).toMatchObject({ check: { correct: false }, after: { box: 0, due: TODAY } })
    expect(currentResult(next(state))).toBeNull()
  })

  it('ignores actions out of turn', () => {
    const answered = answerRight(start)
    expect(answerRight(answered)).toBe(answered)
    expect(sessionReducer(answered, { type: 'interrupt' })).toBe(answered)
    expect(next(start)).toBe(start)
    expect(hear(start)).toBe(start)
    const answer = { exercise: 'spelling', letter: 'C', accidental: 0 } as const
    expect(sessionReducer(start, { type: 'answer', answer, now: 0, ...EMPTY })).toBe(start)
    const finished = sessionReducer(answered, { type: 'finish' })
    expect(next(finished)).toBe(finished)
    expect(answerRight(finished)).toBe(finished)
  })

  it('can drop the ear questions left', () => {
    const skip = { type: 'skipEar', now: 0, ...EMPTY } as const
    expect(sessionReducer(start, skip)).toBe(start)
    for (let seed = 0; seed < 30; seed++) {
      let state = create(DAILY, seed)
      const before = state.plan!.findIndex((card) => card.exercise === 'ear')
      while (state.index < before) state = next(answerRight(state))
      state = sessionReducer(state, skip)
      while (state.status !== 'finished') {
        expect(state.current.exercise).not.toBe('ear')
        state = next(answerRight(state))
      }
      expect(isComplete(state)).toBe(true)
      expect([11, 12]).toContain(state.total)
    }
  })

  it('finishes when only ear questions were left', () => {
    let state = create(DAILY, 1)
    const ear = state.plan!.filter((card) => card.exercise === 'ear')
    state = { ...state, plan: [...state.plan!.filter((card) => card.exercise !== 'ear'), ...ear] }
    state = { ...state, results: state.plan!.slice(0, -ear.length).map(() => answerRight(start).results[0]!) }
    state = { ...state, index: state.results.length }
    state = sessionReducer(state, { type: 'skipEar', now: 0, ...EMPTY })
    expect(isComplete(state)).toBe(true)
  })
})

test('progress counts each card once, as it ends', () => {
  const start = create(FREE)
  const [miss] = answerWrong(start).results
  const [right] = answerRight(start).results
  const recovered = { ...right!, before: miss!.after }
  expect(sessionProgress([miss!])).toEqual({ progressed: 0, toReview: [miss] })
  expect(sessionProgress([miss!, recovered])).toEqual({ progressed: 1, toReview: [] })
  expect(sessionProgress([right!, miss!])).toEqual({ progressed: 0, toReview: [miss] })
})

describe('focused practice and quizzes', () => {
  const REGISTER: SessionConfig = { ...FREE, exercise: 'ear', level: 'N2', focus: { kind: 'register', register: 'low' } }
  const PAIR: SessionConfig = { ...FREE, exercise: 'ear', direction: 'mixed', focus: { kind: 'pair', pair: ['7M', '7m'] } }
  const QUIZ: SessionConfig = {
    mode: 'lesson',
    lessonId: 'ear-intervals',
    stepId: 'n1-3',
    level: 'N1',
    direction: 'desc',
    intervals: ['3m', '3M'],
    registers: ['mid'],
  }
  const registers = (asked: readonly ExerciseQuestion[]) => new Set(asked.map((q) => registerOf(lowerMidi(q.question))))

  it('register: one register, every interval of the level', () => {
    const { asked } = play(REGISTER, 1, 200)
    expect(registers(asked)).toEqual(new Set(['low']))
    expect(new Set(asked.map((q) => q.question.interval)).size).toBe(7)
    expect(earChoicesOf(REGISTER)).toHaveLength(7)
    expect([earSource(REGISTER), countsForReview(REGISTER)]).toEqual(['register', true])
  })

  it('pair: the two intervals only, evenly and not alternately', () => {
    const { asked } = play({ ...PAIR, registers: UPPER_REGISTERS }, 1, 1000)
    const minor = asked.filter((q) => q.question.interval === '7m').length
    expect(Math.abs(minor - 500)).toBeLessThan(60)
    const repeats = asked.filter((q, i) => q.question.interval === asked[i - 1]?.question.interval).length
    expect(Math.abs(repeats - 500)).toBeLessThan(60)
    expect(registers(asked)).toEqual(new Set(['mid', 'high']))
    expect(earChoicesOf(PAIR)).toEqual(['7m', '7M'])
    expect([earSource(PAIR), countsForReview(PAIR)]).toEqual(['pair', false])
  })

  it('quiz: 10 questions in the step', () => {
    const { state, asked } = play(QUIZ, 1, 100)
    expect(asked).toHaveLength(10)
    expect(isComplete(state)).toBe(true)
    expect(registers(asked)).toEqual(new Set(['mid']))
    expect(asked.every(({ exercise, question: q }) => exercise === 'ear' && q.direction === 'desc')).toBe(true)
    expect(earChoicesOf(QUIZ)).toEqual(['3m', '3M'])
    expect([earSource(QUIZ), countsForReview(QUIZ)]).toEqual(['lesson', false])
  })

  it('the rest counts for review', () => {
    expect([DAILY, EAR].map(earSource)).toEqual(['daily', 'free'])
    expect([DAILY, EAR].every(countsForReview)).toBe(true)
  })
})
