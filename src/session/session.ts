import type { IntervalWeights } from '../core/generator'
import type { DirectionSetting, LevelId } from '../core/levels'
import {
  checkAnswer,
  generateExerciseQuestion,
  type Answer,
  type CheckResult,
  type ExerciseId,
  type ExerciseQuestion,
} from '../exercises'
import { createRng, shuffle } from './random'

/** Number of questions per exercise in a daily session. */
export const DAILY_COUNTS: Readonly<Record<ExerciseId, number>> = {
  spelling: 5,
  staff: 5,
  fretboard: 5,
}

interface BaseConfig {
  readonly level: LevelId
  readonly direction: DirectionSetting
  /** Usually `deriveWeights(stats, ...)`. */
  readonly weights?: IntervalWeights
}

export type SessionConfig =
  | (BaseConfig & { readonly mode: 'daily' })
  | (BaseConfig & { readonly mode: 'free'; readonly exercise: ExerciseId })

export interface SessionResult {
  readonly question: ExerciseQuestion
  readonly answer: Answer
  readonly check: CheckResult
  readonly elapsedMs: number
}

export interface SessionState {
  readonly config: SessionConfig
  readonly seed: number
  readonly status: 'answering' | 'answered' | 'finished'
  /** Exercise of each question; null in free mode. */
  readonly plan: readonly ExerciseId[] | null
  /** Zero-based index of the current question. */
  readonly index: number
  /** Null in free mode, which is endless. */
  readonly total: number | null
  /** Stays the last question once finished. */
  readonly current: ExerciseQuestion
  readonly shownAt: number
  readonly score: number
  /** One per answered question, in order. */
  readonly results: readonly SessionResult[]
}

/** `now` is in milliseconds, from any clock used consistently. */
export type SessionAction =
  | { readonly type: 'answer'; readonly answer: Answer; readonly now: number }
  /** `weights` replaces the current ones, to follow stats during free practice. */
  | { readonly type: 'next'; readonly now: number; readonly weights?: IntervalWeights }
  /** Ends the session early; the only way to end a free one. */
  | { readonly type: 'finish' }

function drawQuestion(
  config: SessionConfig,
  seed: number,
  index: number,
  exercise: ExerciseId,
  previous?: ExerciseQuestion,
): ExerciseQuestion {
  return generateExerciseQuestion({
    id: `q${index + 1}`,
    exercise,
    level: config.level,
    direction: config.direction,
    weights: config.weights,
    // One independent stream per question; stream 0 shuffles the plan.
    rng: createRng(seed + Math.imul(index + 1, 0x9e3779b1)),
    previous: previous?.question,
  })
}

export function createSession(
  config: SessionConfig,
  { seed, now }: { readonly seed: number; readonly now: number },
): SessionState {
  const plan =
    config.mode === 'daily'
      ? shuffle(
          (Object.keys(DAILY_COUNTS) as ExerciseId[]).flatMap((id) =>
            Array.from({ length: DAILY_COUNTS[id] }, () => id),
          ),
          createRng(seed),
        )
      : null
  const exercise = config.mode === 'daily' ? plan![0]! : config.exercise
  return {
    config,
    seed,
    status: 'answering',
    plan,
    index: 0,
    total: plan?.length ?? null,
    current: drawQuestion(config, seed, 0, exercise),
    shownAt: now,
    score: 0,
    results: [],
  }
}

/** Pure. Actions that make no sense in the current status return the same state. */
export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'answer': {
      const { current } = state
      if (state.status !== 'answering' || action.answer.exercise !== current.exercise) return state
      const check = checkAnswer(current, action.answer)
      return {
        ...state,
        status: 'answered',
        score: state.score + (check.correct ? 1 : 0),
        results: [
          ...state.results,
          {
            question: current,
            answer: action.answer,
            check,
            elapsedMs: Math.max(0, action.now - state.shownAt),
          },
        ],
      }
    }
    case 'next': {
      if (state.status !== 'answered') return state
      const index = state.index + 1
      if (state.total !== null && index >= state.total) return { ...state, status: 'finished' }
      const config = action.weights ? { ...state.config, weights: action.weights } : state.config
      const exercise = state.plan?.[index] ?? state.current.exercise
      return {
        ...state,
        config,
        status: 'answering',
        index,
        current: drawQuestion(config, state.seed, index, exercise, state.current),
        shownAt: action.now,
      }
    }
    case 'finish':
      return state.status === 'finished' ? state : { ...state, status: 'finished' }
  }
}

/** True when every question was answered: only then does a daily session count. */
export function isComplete(state: SessionState): boolean {
  return state.status === 'finished' && state.results.length === state.total
}

/** Result of the current question, once answered. */
export function currentResult(state: SessionState): SessionResult | null {
  return state.results[state.index] ?? null
}
