// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { degreeChoice, levelChoices, levelDegrees, SCALE_MODES } from '../core/degree'
import { createRng } from '../session/random'
import {
  answerQuestion, createSeries, isFinished, isRight, nearestTo, nextQuestion, planSeries, scoreOf, SERIES_LENGTH,
} from './series'

const LEVELS = ['N1', 'N2', 'N3'] as const

describe('planSeries', () => {
  for (const mode of SCALE_MODES) {
    for (const level of LEVELS) {
      it(`is balanced and never repeats a note: ${mode} ${level}`, () => {
        const choices = levelChoices(mode, level)
        const seen = new Set<string>()
        for (let seed = 0; seed < 300; seed++) {
          const plan = planSeries(mode, level, createRng(seed))
          expect(plan).toHaveLength(SERIES_LENGTH)
          plan.forEach((id, i) => {
            expect(levelDegrees(mode, level)).toContain(id)
            expect(id).not.toBe(plan[i - 1])
          })
          const counts = choices.map((choice) => plan.filter((id) => degreeChoice(id) === choice).length)
          const mean = SERIES_LENGTH / choices.length
          for (const count of counts) expect(Math.abs(count - mean)).toBeLessThanOrEqual(1)
          for (const id of plan) seen.add(id)
        }
        expect(seen).toEqual(new Set(levelDegrees(mode, level)))
      })
    }
  }

  it('cannot be foreseen', () => {
    const plans = Array.from({ length: 200 }, (_, seed) => planSeries('major', 'N1', createRng(seed)))
    expect(new Set(plans.map((plan) => plan.join())).size).toBeGreaterThan(195)
    // No degree has a favourite place, nor is the count always the same.
    for (const place of [0, 7, 14]) {
      const counts = levelChoices('major', 'N1').map((id) => plans.filter((plan) => degreeChoice(plan[place]!) === id).length)
      for (const count of counts) expect(count).toBeGreaterThan(40)
    }
    expect(new Set(plans.map((plan) => plan.filter((id) => id === '3').length)).size).toBeGreaterThan(1)
  })
})

it('takes 1 and 8 as a single answer', () => {
  for (const asked of ['1', '8'] as const) {
    expect(isRight({ asked, chosen: '1', ms: null })).toBe(true)
    expect(isRight({ asked, chosen: '5', ms: null })).toBe(false)
  }
  expect(isRight({ asked: '5', chosen: '1', ms: null })).toBe(false)
})

it('goes on only once answered, and keeps the first answer', () => {
  let series = createSeries({ mode: 'major', level: 'N2', tonic: 0 }, createRng(1))
  expect(nextQuestion(series)).toBe(series)
  for (const [i, asked] of series.questions.entries()) {
    const wrong = degreeChoice(asked) === '5' ? '1' : '5'
    series = answerQuestion(series, i < 4 ? wrong : degreeChoice(asked), 1234.6)
    expect(answerQuestion(series, wrong, 1)).toBe(series)
    series = nextQuestion(series)
  }
  expect(isFinished(series)).toBe(true)
  expect(scoreOf(series)).toBe(11)
  expect(series.answers[0]!.ms).toBe(1235)
  expect(answerQuestion(series, '1', 1)).toBe(series)
  expect(nextQuestion(series)).toBe(series)
})

it('compares with the nearest of 1 and 8', () => {
  expect(nearestTo('7', '1')).toBe('8')
  expect(nearestTo('2', '1')).toBe('1')
  expect(nearestTo('2', '7')).toBe('7')
})
