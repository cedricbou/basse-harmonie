// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import { accidentals, isStagePassed, nextStage, stageKey, suggestTonic, type TonicId } from '.'
import {
  ANSWERS_LIMIT, confusions, degreeScores, frequentConfusions, passedTonics, recordAnswer, recordSeries, resultsOf,
} from './results'
import type { DegreeAnswer } from './series'
import { EMPTY_DEGREES } from './storage'

const N1 = { mode: 'major', level: 'N1' } as const
const answer = (asked: DegreeAnswer['asked'], chosen: DegreeAnswer['chosen'], ms: number | null = 1000) => ({ asked, chosen, ms })
const times = <T>(count: number, item: T): T[] => Array.from({ length: count }, () => item)

it('passes a level with 12 out of 15 in three different keys', () => {
  let data = EMPTY_DEGREES
  const play = (tonic: TonicId, score: number) => (data = recordSeries(data, { ...N1, tonic }, score))
  play(0, 15)
  play(0, 15)
  play(0, 14)
  play(2, 12)
  play(7, 11)
  expect(passedTonics(resultsOf(data, N1))).toEqual([0, 2])
  expect(isStagePassed(data, N1)).toBe(false)
  play(7, 12)
  expect(isStagePassed(data, N1)).toBe(true)
  // A worse series later takes nothing away.
  play(7, 3)
  expect(isStagePassed(data, N1)).toBe(true)
  // Each mode and each level on its own.
  expect(isStagePassed(data, { mode: 'minor', level: 'N1' })).toBe(false)
  expect(isStagePassed(data, { mode: 'major', level: 'N2' })).toBe(false)
})

it('suggests keys not passed yet, apart from each other, easier first', () => {
  const follow = (mode: 'major' | 'minor', first: TonicId, count: number) => {
    const passed = [first]
    while (passed.length < count) passed.push(suggestTonic(mode, passed, passed.at(-1)!))
    return passed
  }
  // C, D, B flat, E, A flat, F sharp, then the easiest of the rest.
  expect(follow('major', 0, 7)).toEqual([0, 2, 10, 4, 8, 6, 7])
  // A, B, G minor.
  expect(follow('minor', 9, 3)).toEqual([9, 11, 7])
  expect(new Set(follow('major', 0, 12)).size).toBe(12)
  const all = Array.from({ length: 12 }, (_, id) => id)
  expect(suggestTonic('major', all, 0)).not.toBe(0)
  // Failed in C: another key all the same.
  expect(suggestTonic('major', [], 0)).toBe(2)
})

it('counts the accidentals of each key', () => {
  expect(Array.from({ length: 12 }, (_, id) => accidentals('major', id))).toEqual([0, 5, 2, 3, 4, 1, 6, 1, 4, 3, 2, 5])
  expect(Array.from({ length: 12 }, (_, id) => accidentals('minor', id))).toEqual([3, 4, 1, 6, 1, 4, 3, 2, 5, 0, 5, 2])
})

it('recommends what comes next', () => {
  const after = (stage: Parameters<typeof nextStage>[0], ...passed: string[]) => nextStage(stage, (s) => passed.includes(stageKey(s)))
  expect(after(N1)).toEqual(N1)
  expect(after(N1, 'major/N1')).toEqual({ mode: 'major', level: 'N2' })
  expect(after(N1, 'major/N1', 'major/N2', 'major/N3')).toEqual({ mode: 'minor', level: 'N1' })
  expect(after({ mode: 'minor', level: 'N3' }, 'minor/N3', 'major/N1', 'major/N2', 'major/N3')).toEqual({ mode: 'minor', level: 'N1' })
  expect(after(N1, ...['major', 'minor'].flatMap((mode) => ['N1', 'N2', 'N3'].map((n) => `${mode}/${n}`)))).toBeNull()
})

it('keeps the latest answers, by mode and level', () => {
  let data = EMPTY_DEGREES
  for (let i = 0; i <= ANSWERS_LIMIT; i++) data = recordAnswer(data, N1, answer('3', '3', i))
  expect(resultsOf(data, N1).answers).toHaveLength(ANSWERS_LIMIT)
  expect(resultsOf(data, N1).answers[0]!.ms).toBe(1)
  expect(resultsOf(data, { mode: 'minor', level: 'N1' }).answers).toEqual([])
})

it('scores each degree, 1 and 8 together, without concluding too early', () => {
  const answers = [...times(3, answer('1', '1')), ...times(2, answer('8', '5')), ...times(4, answer('3', '3', null))]
  expect(degreeScores({ answers, best: {} }, N1)).toEqual([
    { id: '1', right: 3, total: 5, enough: true, median: 1000 },
    { id: '3', right: 4, total: 4, enough: false, median: null },
    { id: '5', right: 0, total: 0, enough: false, median: null },
  ])
})

it('finds confusions, and tells habits from accidents', () => {
  const answers = [
    ...times(2, answer('3', '5')), answer('1', '5'), ...times(2, answer('8', '5')), answer('1', '1'), answer('8', '1'),
  ]
  expect(confusions(answers)).toEqual([
    { asked: '1', chosen: '5', count: 3, total: 5 },
    { asked: '3', chosen: '5', count: 2, total: 2 },
  ])
  expect(frequentConfusions({ answers, best: {} })).toEqual([{ asked: '1', chosen: '5', count: 3, total: 5 }])
  const rare = [...times(3, answer('5', '3')), ...times(18, answer('5', '5'))]
  expect(frequentConfusions({ answers: rare, best: {} })).toEqual([])
})
