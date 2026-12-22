// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { degreeChoice, levelChoices, type DegreeId } from '../core/degree'
import { MIN_ATTEMPTS, medianOf } from '../stats/stats'
import { KEYS_TO_PASS, PASS_SCORE, TONIC_IDS, type Stage, type TonicId } from './keys'
import { isRight, type DegreeAnswer, type SeriesConfig } from './series'
import type { DegreesData } from './storage'

/** Answers kept for each mode and level: older ones are dropped, so that the figures follow progress. */
export const ANSWERS_LIMIT = 300

/** Results of one mode at one level. */
export interface StageResults {
  /** Oldest first. */
  readonly answers: readonly DegreeAnswer[]
  /** Best score of a whole series, by tonic. */
  readonly best: Readonly<Partial<Record<TonicId, number>>>
}

/** Saved: never changes. */
export type StageKey = `${Stage['mode']}/${Stage['level']}`
export const stageKey = ({ mode, level }: Stage): StageKey => `${mode}/${level}`

const NOTHING: StageResults = { answers: [], best: {} }

export const resultsOf = (data: DegreesData, stage: Stage): StageResults => data.results[stageKey(stage)] ?? NOTHING

const withResults = (data: DegreesData, stage: Stage, results: StageResults): DegreesData => ({
  ...data,
  results: { ...data.results, [stageKey(stage)]: results },
})

export function recordAnswer(data: DegreesData, stage: Stage, answer: DegreeAnswer): DegreesData {
  const results = resultsOf(data, stage)
  return withResults(data, stage, { ...results, answers: [...results.answers, answer].slice(-ANSWERS_LIMIT) })
}

/** Only for a whole series. */
export function recordSeries(data: DegreesData, config: SeriesConfig, score: number): DegreesData {
  const results = resultsOf(data, config)
  const best = Math.max(score, results.best[config.tonic] ?? 0)
  return withResults(data, config, { ...results, best: { ...results.best, [config.tonic]: best } })
}

export const passedTonics = ({ best }: StageResults): TonicId[] => TONIC_IDS.filter((id) => (best[id] ?? 0) >= PASS_SCORE)

export const isStagePassed = (data: DegreesData, stage: Stage) =>
  passedTonics(resultsOf(data, stage)).length >= KEYS_TO_PASS

export interface DegreeScore {
  readonly id: DegreeId
  readonly right: number
  readonly total: number
  /** False: too few answers for a percentage. */
  readonly enough: boolean
  /** In ms, null when there are too few known times. */
  readonly median: number | null
}

/** One per choice of the stage, from the lowest. */
export function degreeScores({ answers }: StageResults, { mode, level }: Stage): DegreeScore[] {
  return levelChoices(mode, level).map((id) => {
    const asked = answers.filter((answer) => degreeChoice(answer.asked) === id)
    return {
      id,
      right: asked.filter(isRight).length,
      total: asked.length,
      enough: asked.length >= MIN_ATTEMPTS,
      median: medianOf(asked.flatMap(({ ms }) => ms ?? [])),
    }
  })
}

export interface DegreeConfusion {
  readonly asked: DegreeId
  readonly chosen: DegreeId
  readonly count: number
  /** Times `asked` was asked. */
  readonly total: number
}

/** Every mistake, as choices, most frequent first. */
export function confusions(answers: readonly DegreeAnswer[]): DegreeConfusion[] {
  const found = new Map<string, DegreeConfusion>()
  for (const answer of answers) {
    if (isRight(answer)) continue
    const [asked, chosen] = [degreeChoice(answer.asked), degreeChoice(answer.chosen)]
    const key = `${asked}/${chosen}`
    const total = answers.filter((other) => degreeChoice(other.asked) === asked).length
    found.set(key, { asked, chosen, total, count: (found.get(key)?.count ?? 0) + 1 })
  }
  return [...found.values()].sort((a, b) => b.count - a.count)
}

/** A habit rather than an accident: same thresholds as `confusedPairs` in `stats/earFindings.ts`. */
const MIN_CONFUSIONS = 3
const MIN_CONFUSION_RATE = 0.15

export const frequentConfusions = ({ answers }: StageResults) =>
  confusions(answers).filter(({ count, total }) => count >= MIN_CONFUSIONS && count / total >= MIN_CONFUSION_RATE)
