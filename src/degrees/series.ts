// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { Rng } from '../core/generator'
import { degreeChoice, getDegree, levelChoices, type DegreeId, type ScaleMode } from '../core/degree'
import type { LevelId } from '../core/levels'
import { shuffle } from '../session/random'
import type { TonicId } from './keys'

export const SERIES_LENGTH = 15

/** What a series is about: it never changes on the way. */
export interface SeriesConfig {
  readonly mode: ScaleMode
  readonly level: LevelId
  readonly tonic: TonicId
}

export interface DegreeAnswer {
  /** The degree played: 1 and 8 apart. */
  readonly asked: DegreeId
  /** One of `levelChoices`: 1 also stands for 8. */
  readonly chosen: DegreeId
  /** Response time, null when unknown. */
  readonly ms: number | null
}

export interface Series extends SeriesConfig {
  /** Degrees to play. */
  readonly questions: readonly DegreeId[]
  /** Question on screen; past the last one, the series is over. */
  readonly index: number
  readonly answers: readonly DegreeAnswer[]
}

/**
 * Every choice about equally often, in an order that never repeats a note. When
 * the count would come out even, some are drawn apart (4 to 6 of each at the
 * first level): otherwise the last answers could be found by counting.
 */
export function planSeries(mode: ScaleMode, level: LevelId, rng: Rng): DegreeId[] {
  const choices = levelChoices(mode, level)
  const even = SERIES_LENGTH % choices.length === 0
  const each = Math.floor(SERIES_LENGTH / choices.length) - (even ? 1 : 0)
  const certain = Array.from({ length: each }, () => choices).flat()
  const extra = shuffle(even ? [...choices, ...choices] : choices, rng).slice(0, SERIES_LENGTH - certain.length)

  let high = rng() < 0.5
  // The tonic is played low and high in turn: one choice, two notes.
  const order = shuffle([...certain, ...extra].map((id) => (id === '1' && (high = !high) ? '8' : id)), rng)
  // Swaps notes at random until no two neighbours are the same. No note is more than a third: it ends at once.
  for (let i = 1; i < order.length; i++) {
    if (order[i] !== order[i - 1]) continue
    const j = Math.floor(rng() * order.length)
    ;[order[i], order[j]] = [order[j]!, order[i]!]
    i = 0
  }
  return order
}

export const createSeries = ({ mode, level, tonic }: SeriesConfig, rng: Rng): Series => ({
  mode,
  level,
  tonic,
  questions: planSeries(mode, level, rng),
  index: 0,
  answers: [],
})

export const isAnswered = ({ answers, index }: Series) => answers.length > index
export const isFinished = ({ questions, index }: Series) => index >= questions.length

export const isRight = ({ asked, chosen }: DegreeAnswer) => degreeChoice(asked) === degreeChoice(chosen)
export const scoreOf = ({ answers }: Pick<Series, 'answers'>) => answers.filter(isRight).length

/** The same series when there is nothing left to answer: only the first answer counts. */
export function answerQuestion(series: Series, chosen: DegreeId, ms: number | null): Series {
  if (isFinished(series) || isAnswered(series)) return series
  const asked = series.questions[series.index]!
  return { ...series, answers: [...series.answers, { asked, chosen, ms: ms === null ? null : Math.round(ms) }] }
}

/** The same series until its question is answered. */
export const nextQuestion = (series: Series): Series =>
  isAnswered(series) ? { ...series, index: series.index + 1 } : series

/** The note standing for a choice next to the one played: of 1 and 8, the nearest. */
export const nearestTo = (asked: DegreeId, chosen: DegreeId): DegreeId =>
  degreeChoice(chosen) === '1' ? (getDegree(asked).semitones > 6 ? '8' : '1') : chosen
