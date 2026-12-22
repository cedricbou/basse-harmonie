// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { Rng } from '../core/generator'
import type { Direction, IntervalId } from '../core/interval'
import { earInterval, type Card } from '../exercises'
import { shuffle } from '../session/random'
import type { SessionResult } from '../session'

export const QUIZ_LENGTH = 10
export const PASS_SCORE = 8
/** The same interval is not asked more often than this in a row. */
const MAX_RUN = 3

function longestRun(items: readonly unknown[]): number {
  let run = 0
  return Math.max(...items.map((item, i) => (run = i > 0 && item === items[i - 1] ? run + 1 : 1)))
}

/**
 * Every interval about equally often, in random order. When the count would
 * come out even, two questions are drawn apart (4 to 6 of each for a pair):
 * otherwise the last answers could be found by counting.
 */
export function planQuiz(intervals: readonly IntervalId[], direction: Direction, rng: Rng): Card[] {
  const size = intervals.length
  const even = QUIZ_LENGTH % size === 0
  const each = Math.floor(QUIZ_LENGTH / size) - (even ? 1 : 0)
  const certain = Array.from({ length: each }, () => intervals).flat()
  const extra = shuffle(even ? [...intervals, ...intervals] : intervals, rng).slice(0, QUIZ_LENGTH - certain.length)
  let order = shuffle([...certain, ...extra], rng)
  for (let i = 0; i < 100 && longestRun(order) > MAX_RUN; i++) order = shuffle(order, rng)
  return order.map((interval) => ({ exercise: 'ear', interval, direction, start: null }))
}

/** Pairs mistaken for each other in a quiz, most frequent first. */
export function mistakenPairs(results: readonly SessionResult[]): (readonly [IntervalId, IntervalId])[] {
  const pairs = new Map<string, { pair: readonly [IntervalId, IntervalId]; count: number }>()
  for (const { question, answer, check } of results) {
    if (check.correct || answer.exercise !== 'ear') continue
    const pair = [earInterval(question.question.interval), earInterval(answer.interval)] as const
    const key = [...pair].sort().join('/')
    pairs.set(key, { pair, count: (pairs.get(key)?.count ?? 0) + 1 })
  }
  return [...pairs.values()].sort((a, b) => b.count - a.count).map(({ pair }) => pair)
}
