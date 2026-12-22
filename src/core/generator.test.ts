// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import { noteToPositions } from './fretboard'
import { pick, questionsFor, START_NOTES } from './generator'
import { identifyInterval, transpose, type IntervalId } from './interval'
import { LEVEL_INTERVALS, type LevelId } from './levels'

const EXPECTED: Record<LevelId, IntervalId[]> = {
  N1: ['3m', '3M', '5J', '8ve'],
  N2: ['3m', '3M', '5J', '8ve', '4J', '7m', '7M'],
  N3: ['2m', '2M', '3m', '3M', '4J', '4A', '5d', '5J', '6m', '6M', '7m', '7M', '8ve'],
}

const ALLOWED_STARTS = new Set([
  'C0', 'D0', 'E0', 'F0', 'G0', 'A0', 'B0',
  'C1', 'D1', 'F1', 'G1', 'A1',
  'D-1', 'E-1', 'G-1', 'A-1', 'B-1',
])

test('levels', () => {
  expect(LEVEL_INTERVALS).toEqual(EXPECTED)
})

test('start notes: 20 naturals and 13 black keys spelled two ways', () => {
  expect(START_NOTES).toHaveLength(46)
  expect(new Set(START_NOTES.map((s) => `${s.letter}${s.accidental}`))).toEqual(ALLOWED_STARTS)
})

describe('questionsFor', () => {
  for (const level of ['N1', 'N2', 'N3'] as const) {
    test(`${level}: every question is playable and spelled right`, () => {
      for (const interval of EXPECTED[level]) {
        for (const direction of ['asc', 'desc'] as const) {
          const questions = questionsFor(level, interval, direction)
          expect(questions.length).toBeGreaterThan(10)
          for (const q of questions) {
            expect(noteToPositions(q.start)).not.toEqual([])
            expect(noteToPositions(q.target)).not.toEqual([])
            expect(transpose(q.start, interval, direction)).toEqual(q.target)
            expect(identifyInterval(q.start, q.target)).toEqual({ interval, direction })
            if (level !== 'N3') expect(Math.abs(q.target.accidental)).toBeLessThan(2)
          }
        }
      }
    })
  }

  it('allows double accidentals in N3', () => {
    expect(questionsFor('N3', '6m', 'asc').some((q) => Math.abs(q.target.accidental) === 2)).toBe(true)
  })
})

test.each([[0, 'a'], [0.5, 'b'], [0.999999, 'c'], [1, 'c']])('pick stays in bounds (%d)', (value, expected) => {
  expect(pick(['a', 'b', 'c'], () => value)).toBe(expected)
})
