// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { DirectionSetting, LevelId } from '../core/levels'
import {
  checkAnswer,
  generateExerciseQuestion,
  type Answer,
  type Card,
  type CheckResult,
  type ExerciseId,
  type ExerciseQuestion,
} from '../exercises'
import { cardKey, cardOf, isFast, pickFree, planDaily, review, type Cards, type CardState } from '../review'
import { createRng } from './random'

/** Beyond this, the player was away: the response time means nothing. */
export const MAX_ELAPSED_MS = 60_000

interface BaseConfig {
  readonly level: LevelId
  readonly direction: DirectionSetting
}

export type SessionConfig =
  /** `ear`: whether to include the ear exercise, which needs the sound. */
  | (BaseConfig & { readonly mode: 'daily'; readonly ear: boolean })
  | (BaseConfig & { readonly mode: 'free'; readonly exercise: ExerciseId })

export interface SessionResult {
  readonly question: ExerciseQuestion
  readonly answer: Answer
  readonly check: CheckResult
  /** Null when unknown: page hidden meanwhile, or far too long. */
  readonly elapsedMs: number | null
  /** State of the card before (undefined if new) and after the answer. */
  readonly before: CardState | undefined
  readonly after: CardState
}

export interface SessionState {
  readonly config: SessionConfig
  readonly seed: number
  readonly status: 'answering' | 'answered' | 'finished'
  /** Card of each question; null in free mode. */
  readonly plan: readonly Card[] | null
  /** Zero-based index of the current question. */
  readonly index: number
  /** Null in free mode, which is endless. */
  readonly total: number | null
  /** Stays the last question once finished. */
  readonly current: ExerciseQuestion
  /** Whether the question can be answered: by ear, only once it is playing. */
  readonly answerable: boolean
  /** When the clock started; null while the question is played for the first time. */
  readonly readyAt: number | null
  /** Set when the player was away, which spoils the response time. */
  readonly interrupted: boolean
  readonly score: number
  /** One per answered question, in order. */
  readonly results: readonly SessionResult[]
}

/** What the player knows and the local day (see `localDay`), as of now. */
export interface ReviewContext {
  readonly cards: Cards
  readonly today: number
}

/** `now` is in milliseconds, from any clock used consistently. */
export type SessionAction =
  | ({ readonly type: 'answer'; readonly answer: Answer; readonly now: number } & ReviewContext)
  | ({ readonly type: 'next'; readonly now: number } & ReviewContext)
  /** Ear: the question has started to sound. */
  | { readonly type: 'heard' }
  /** Ear: the question was played once. */
  | { readonly type: 'ready'; readonly now: number }
  /** The player went away: page hidden, settings open... */
  | { readonly type: 'interrupt' }
  /** Daily: drops the ear questions left, when there is no sound. */
  | ({ readonly type: 'skipEar'; readonly now: number } & ReviewContext)
  /** Ends the session early; the only way to end a free one. */
  | { readonly type: 'finish' }

/** The part of the state that starts afresh with each question. */
function ask(
  { config, seed, plan, index, previous }: Pick<SessionState, 'config' | 'seed' | 'plan' | 'index'> & {
    readonly previous: readonly ExerciseQuestion[]
  },
  { cards, today, now }: ReviewContext & { readonly now: number },
) {
  // One independent stream per question; stream 0 makes the plan.
  const rng = createRng(seed + Math.imul(index + 1, 0x9e3779b1))
  const card =
    config.mode === 'free'
      ? pickFree({ ...config, cards, today, recent: previous.map(cardOf) }, rng)
      : plan![index]!
  const isEar = card.exercise === 'ear'
  return {
    index,
    status: 'answering',
    current: generateExerciseQuestion({
      id: `q${index + 1}`,
      card,
      rng,
      previous: previous.at(-1)?.question,
    }),
    answerable: !isEar,
    readyAt: isEar ? null : now,
    interrupted: false,
  } as const
}

export function createSession(
  config: SessionConfig,
  { seed, now, cards, today }: { readonly seed: number; readonly now: number } & ReviewContext,
): SessionState {
  const plan = config.mode === 'daily' ? planDaily({ ...config, cards, today }, createRng(seed)) : null
  return {
    config,
    seed,
    plan,
    total: plan?.length ?? null,
    score: 0,
    results: [],
    ...ask({ config, seed, plan, index: 0, previous: [] }, { cards, today, now }),
  }
}

function elapsed({ readyAt, interrupted }: SessionState, now: number): number | null {
  if (interrupted) return null
  // By ear, answering before the end of the first playback counts as 0.
  const ms = readyAt === null ? 0 : Math.max(0, now - readyAt)
  return ms > MAX_ELAPSED_MS ? null : ms
}

/** Pure. Actions that make no sense in the current status return the same state. */
export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'answer': {
      const { current } = state
      if (state.status !== 'answering' || !state.answerable) return state
      if (action.answer.exercise !== current.exercise) return state
      const check = checkAnswer(current, action.answer)
      const elapsedMs = elapsed(state, action.now)
      const before = action.cards[cardKey(cardOf(current))]
      const fast = isFast(current.exercise, elapsedMs)
      const after = review(before, { correct: check.correct, fast }, action.today)
      return {
        ...state,
        status: 'answered',
        score: state.score + (check.correct ? 1 : 0),
        results: [...state.results, { question: current, answer: action.answer, check, elapsedMs, before, after }],
      }
    }
    case 'next': {
      if (state.status !== 'answered') return state
      const index = state.index + 1
      if (state.total !== null && index >= state.total) return { ...state, status: 'finished' }
      const previous = state.results.map(({ question }) => question)
      return { ...state, ...ask({ ...state, index, previous }, action) }
    }
    case 'heard':
      return state.status === 'answering' && !state.answerable ? { ...state, answerable: true } : state
    case 'ready':
      return state.status === 'answering' && state.answerable && state.readyAt === null
        ? { ...state, readyAt: action.now }
        : state
    case 'interrupt':
      return state.status === 'answering' && !state.interrupted ? { ...state, interrupted: true } : state
    case 'skipEar': {
      if (state.status !== 'answering' || !state.plan) return state
      const { results, index } = state
      const plan = [
        ...state.plan.slice(0, index),
        ...state.plan.slice(index).filter(({ exercise }) => exercise !== 'ear'),
      ]
      const next = { ...state, plan, total: plan.length }
      if (index >= plan.length) return { ...next, status: 'finished' }
      return { ...next, ...ask({ ...next, previous: results.map(({ question }) => question) }, action) }
    }
    case 'finish':
      return state.status === 'finished' ? state : { ...state, status: 'finished' }
  }
}

/** True when every question was answered: only then does a daily session count. */
export function isComplete(state: SessionState): boolean {
  return state.status === 'finished' && state.results.length > 0 && state.results.length === state.total
}

/** Result of the current question, once answered. */
export function currentResult(state: SessionState): SessionResult | null {
  return state.results[state.index] ?? null
}

/** What the session changed. A card asked several times counts once. */
export function sessionProgress(results: readonly SessionResult[]): {
  /** Cards that end in a higher box than they started. */
  readonly progressed: number
  /** Last miss of each card still to be reviewed today. */
  readonly toReview: readonly SessionResult[]
} {
  const byCard = new Map<string, SessionResult[]>()
  for (const result of results) {
    const key = cardKey(cardOf(result.question))
    byCard.set(key, [...(byCard.get(key) ?? []), result])
  }
  const all = [...byCard.values()]
  return {
    progressed: all.filter((list) => list.at(-1)!.after.box > (list[0]!.before?.box ?? 0)).length,
    toReview: all.flatMap((list) => (list.at(-1)!.check.correct ? [] : [list.at(-1)!])),
  }
}
