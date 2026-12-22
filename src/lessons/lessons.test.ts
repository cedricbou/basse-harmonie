// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import { positionToMidi } from '../core/fretboard'
import { toMidi } from '../core/note'
import { earChoices, earTarget, sharedStarts } from '../exercises'
import { createRng, createSession, currentResult, sessionReducer } from '../session'
import type { KeyValueStorage } from '../stats'
import {
  colourOf,
  describeFingering,
  EMPTY_LESSONS,
  fingeringOf,
  isPassed,
  LESSONS,
  LESSONS_KEY,
  loadLessons,
  mistakenPairs,
  nextStep,
  passedCount,
  planQuiz,
  QUIZ_LENGTH,
  recordQuiz,
  resetLessons,
  saveLessons,
  stepKey,
  stepsOf,
  tuneOf,
} from '.'

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}
const lesson = LESSONS[0]!
const steps = stepsOf(lesson)

test('definitions: unique ids, choices in order, examples for every step', () => {
  expect(new Set(LESSONS.map(({ id }) => id)).size).toBe(LESSONS.length)
  expect(new Set(steps.map(({ id }) => id)).size).toBe(steps.length)
  expect(steps).toHaveLength(14)
  for (const { intervals, registers } of steps) {
    expect(earChoices('N3').filter((id) => intervals.includes(id))).toEqual(intervals)
    for (const direction of ['asc', 'desc'] as const) {
      for (const id of intervals) expect(sharedStarts([id], direction, registers).length).toBeGreaterThan(5)
    }
  }
})

describe('planQuiz', () => {
  it.each(steps.map((step) => [step.id, step.intervals] as const))('%s: balanced and unpredictable', (_, intervals) => {
    const rng = createRng(1)
    const lasts = new Set<string>()
    for (let i = 0; i < 300; i++) {
      const asked = planQuiz(intervals, 'asc', rng).map(({ interval }) => interval)
      expect(asked).toHaveLength(QUIZ_LENGTH)
      const counts = intervals.map((id) => asked.filter((other) => other === id).length)
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(2)
      expect(asked.join()).not.toMatch(/(?:^|,)(\w+)(?:,\1){3}(?:,|$)/)
      lasts.add(asked.at(-1)!)
    }
    expect(lasts.size).toBe(intervals.length)
  })

  it('cannot be finished by counting, with two intervals', () => {
    const rng = createRng(2)
    const counts = Array.from({ length: 600 }, () => planQuiz(['3m', '3M'], 'asc', rng).filter((c) => c.interval === '3m').length)
    expect(new Set(counts)).toEqual(new Set([4, 5, 6]))
  })
})

test('mistakenPairs: the most frequent first, either way round', () => {
  const step = steps.find(({ id }) => id === 'n1-all')!
  const context = { cards: {}, today: 1 }
  let state = createSession(
    { mode: 'lesson', lessonId: lesson.id, stepId: step.id, level: 'N1', direction: 'asc', intervals: step.intervals },
    { seed: 1, now: 0, ...context },
  )
  const swap = { '3m': '3M', '3M': '3m', '5J': '8ve', '8ve': '8ve' } as const
  while (state.status !== 'finished') {
    state = sessionReducer(state, { type: 'heard' })
    const interval = swap[state.current.question.interval as keyof typeof swap]
    state = sessionReducer(state, { type: 'answer', answer: { exercise: 'ear', interval }, now: 1, ...context })
    expect(currentResult(state)).not.toBeNull()
    state = sessionReducer(state, { type: 'next', now: 1, ...context })
  }
  const pairs = mistakenPairs(state.results).map((pair) => [...pair].sort())
  expect(pairs).toEqual([['3M', '3m'], ['5J', '8ve']])
})

describe('progress', () => {
  const key = (index: number, direction: 'asc' | 'desc' = 'asc') => stepKey(lesson.id, steps[index]!.id, direction)

  it('passes from 8 out of 10, for good, and separately each way', () => {
    let progress = recordQuiz(EMPTY_LESSONS, key(0), 7)
    expect(isPassed(progress, key(0))).toBe(false)
    progress = recordQuiz(recordQuiz(progress, key(0), 8), key(0), 3)
    expect(isPassed(progress, key(0))).toBe(true)
    expect(isPassed(progress, key(0, 'desc'))).toBe(false)
    expect(passedCount(lesson, progress)).toBe(1)
    expect(passedCount(lesson, { ...progress, direction: 'desc' })).toBe(0)
  })

  it('advises the next step not passed, coming back to those skipped', () => {
    expect(nextStep(lesson, EMPTY_LESSONS)?.id).toBe(steps[0]!.id)
    let progress = recordQuiz(EMPTY_LESSONS, key(2), 10)
    expect(nextStep(lesson, progress)?.id).toBe(steps[0]!.id)
    expect(nextStep(lesson, progress, steps[2]!.id)?.id).toBe(steps[3]!.id)
    for (let i = 3; i < steps.length; i++) progress = recordQuiz(progress, key(i), 9)
    expect(nextStep(lesson, progress, steps.at(-1)!.id)?.id).toBe(steps[0]!.id)
    for (const i of [0, 1]) progress = recordQuiz(progress, key(i), 9)
    expect(nextStep(lesson, progress)).toBeNull()
  })

  it('is stored, tolerantly', () => {
    const storage = memoryStorage()
    const progress = { ...recordQuiz(EMPTY_LESSONS, key(1, 'desc'), 6), direction: 'desc' as const }
    expect(saveLessons(storage, progress)).toBe(true)
    expect(loadLessons(storage)).toEqual(progress)
    expect(resetLessons(storage)).toEqual(EMPTY_LESSONS)
    expect(loadLessons(storage)).toEqual(EMPTY_LESSONS)
    expect(loadLessons(null)).toEqual(EMPTY_LESSONS)
    const text = JSON.stringify({ version: 1, direction: 'x', best: { [key(0)]: 9, [key(1)]: 11, [key(2)]: '9', 'a/b/asc': 9 } })
    expect(loadLessons(memoryStorage({ [LESSONS_KEY]: text }))).toEqual({ direction: 'asc', best: { [key(0)]: 9 } })
    for (const bad of ['{', '[]', '{"version":9}', '{"version":1,"best":3}']) {
      expect(loadLessons(memoryStorage({ [LESSONS_KEY]: bad }))).toEqual(EMPTY_LESSONS)
    }
  })
})

describe('hints', () => {
  it('fingerings play the interval, close to the start whenever its shape fits', () => {
    for (const interval of earChoices('N3')) {
      expect(colourOf(interval)).toBeTruthy()
      for (const direction of ['asc', 'desc'] as const) {
        for (const register of ['low', 'mid', 'high'] as const) {
          for (const start of sharedStarts([interval], direction, [register])) {
            const target = earTarget(start, interval, direction)!
            const fingering = fingeringOf(start, target, interval, direction)
            expect(positionToMidi(fingering.start)).toBe(toMidi(start))
            expect(positionToMidi(fingering.target)).toBe(toMidi(target))
          }
        }
      }
    }
  })

  it('are described as shown', () => {
    const say = (startString: 1 | 2 | 3 | 4 | 5, startFret: number, string: 1 | 2 | 3 | 4 | 5, fret: number) =>
      describeFingering({ start: { string: startString, fret: startFret }, target: { string, fret } })
    expect(say(4, 3, 2, 5)).toBe('2 cordes plus aiguës, 2 cases plus haut')
    expect(say(4, 3, 3, 2)).toBe('1 corde plus aiguë, 1 case plus bas')
    expect(say(3, 3, 4, 3)).toBe('1 corde plus grave, même case')
    expect(say(3, 3, 3, 4)).toBe('Même corde, 1 case plus haut')
  })

  it('tunes: only those checked', () => {
    expect(tuneOf('5J', 'asc')?.title).toBe('Ah ! vous dirai-je, maman')
    expect([tuneOf('6m', 'asc'), tuneOf('8ve', 'desc'), tuneOf('4A', 'desc')]).toEqual([null, null, null])
  })
})
