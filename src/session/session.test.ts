import { describe, expect, it, test } from 'vitest'
import { noteToPositions } from '../core/fretboard'
import { isSameQuestion, type Answer, type ExerciseQuestion } from '../exercises'
import {
  createSession,
  currentResult,
  isComplete,
  sessionReducer,
  type SessionConfig,
  type SessionState,
} from '.'

const DAILY: SessionConfig = { mode: 'daily', level: 'N1', direction: 'asc' }
const FREE: SessionConfig = { mode: 'free', exercise: 'staff', level: 'N1', direction: 'asc' }

function rightAnswer(q: ExerciseQuestion): Answer {
  const { target, interval } = q.question
  switch (q.exercise) {
    case 'spelling':
      return { exercise: 'spelling', letter: target.letter, accidental: target.accidental }
    case 'staff':
      return { exercise: 'staff', interval }
    case 'fretboard':
      return { exercise: 'fretboard', position: noteToPositions(target)[0]! }
  }
}

const answerRight = (state: SessionState, now = 0) =>
  sessionReducer(state, { type: 'answer', answer: rightAnswer(state.current), now })
const next = (state: SessionState, now = 0) => sessionReducer(state, { type: 'next', now })

/** Questions asked over at most `count` questions. */
function play(config: SessionConfig, seed: number, count: number) {
  let state = createSession(config, { seed, now: 0 })
  const asked: ExerciseQuestion[] = []
  while (state.status !== 'finished' && asked.length < count) {
    asked.push(state.current)
    state = next(answerRight(state))
  }
  return { state, asked }
}

test('daily: 15 questions, 5 per exercise, shuffled', () => {
  const orders = new Set<string>()
  for (let seed = 0; seed < 50; seed++) {
    const { state, asked } = play(DAILY, seed, 100)
    expect(asked).toHaveLength(15)
    for (const id of ['spelling', 'staff', 'fretboard']) {
      expect(asked.filter((q) => q.exercise === id)).toHaveLength(5)
    }
    expect(new Set(asked.map((q) => q.id)).size).toBe(15)
    expect(state).toMatchObject({ status: 'finished', score: 15, total: 15 })
    expect(isComplete(state)).toBe(true)
    orders.add(asked.map((q) => q.exercise).join())
  }
  expect(orders.size).toBeGreaterThan(40)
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
  // A single interval left makes natural repeats frequent.
  const weights = { '3m': 0, '3M': 0, '5J': 0 }
  for (let seed = 0; seed < 20; seed++) {
    const { asked } = play({ ...FREE, weights }, seed, 200)
    for (let i = 1; i < asked.length; i++) {
      expect(isSameQuestion(asked[i - 1]!.question, asked[i]!.question)).toBe(false)
    }
  }
})

test('same seed, same session', () => {
  expect(play(DAILY, 42, 15)).toEqual(play(DAILY, 42, 15))
  expect(play(DAILY, 42, 15)).not.toEqual(play(DAILY, 43, 15))
})

test('higher weights come up more often', () => {
  const share = (weights?: SessionConfig['weights']) =>
    play({ ...FREE, weights }, 7, 2000).asked.filter((q) => q.question.interval === '3m').length /
    2000
  expect(share()).toBeCloseTo(1 / 4, 1)
  expect(share({ '3m': 3 })).toBeCloseTo(3 / 6, 1)
})

test('new weights can be given with next', () => {
  let state = createSession(FREE, { seed: 1, now: 0 })
  const weights = { '3m': 0, '3M': 0, '8ve': 0 }
  state = sessionReducer(answerRight(state), { type: 'next', now: 0, weights })
  for (let i = 0; i < 20; i++) {
    expect(state.current.question.interval).toBe('5J')
    state = next(answerRight(state))
  }
})

describe('transitions', () => {
  const start = createSession(FREE, { seed: 1, now: 1000 })

  it('measures each answer with the given clock', () => {
    let state = answerRight(start, 3500)
    expect(currentResult(state)?.elapsedMs).toBe(2500)
    state = answerRight(next(state, 10_000), 10_400)
    expect(state.results.map((r) => r.elapsedMs)).toEqual([2500, 400])
    expect(answerRight(start, 0).results[0]?.elapsedMs).toBe(0)
  })

  it('counts wrong answers without scoring them', () => {
    const interval = start.current.question.interval === '3m' ? '3M' : '3m'
    const state = sessionReducer(start, {
      type: 'answer',
      answer: { exercise: 'staff', interval },
      now: 0,
    })
    expect(state).toMatchObject({ status: 'answered', score: 0 })
    expect(state.results[0]?.check.correct).toBe(false)
    expect(currentResult(next(state))).toBeNull()
  })

  it('ignores actions out of turn', () => {
    const answered = answerRight(start)
    expect(answerRight(answered)).toBe(answered)
    expect(next(start)).toBe(start)
    const answer = { exercise: 'spelling', letter: 'C', accidental: 0 } as const
    expect(sessionReducer(start, { type: 'answer', answer, now: 0 })).toBe(start)
    const finished = sessionReducer(answered, { type: 'finish' })
    expect(next(finished)).toBe(finished)
    expect(answerRight(finished)).toBe(finished)
  })
})
