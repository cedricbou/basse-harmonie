// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { INTERVALS, type Direction, type IntervalId } from '../core/interval'
import { ALL_REGISTERS, registerOf, UPPER_REGISTERS, type RegisterId } from '../core/register'
import { compareRates, compareWithin, type Score } from './compare'
import { CURRENT_SOUND, type EarLog } from './earLog'
import { medianOf, MIN_ATTEMPTS } from './stats'

/** Answers needed in each register before comparing them. */
export const MIN_REGISTER_ANSWERS = 30
/** Below this difference, a register is not worth calling harder. */
export const MIN_GAP = 0.1
/**
 * Highest p-value of a clear difference. Stricter than the usual 0.01, because
 * three pairs are compared and the player looks again after every session:
 * see `earSimulation.test.ts`.
 */
export const CLEAR_P = 0.002

export interface EarScore extends Score {
  /** Null when there are too few known times. */
  readonly median: number | null
}

export interface RegisterScore extends EarScore {
  readonly id: RegisterId
}

export type RegisterFinding =
  /** `missing`: answers still needed, per register. */
  | { readonly kind: 'tooFew'; readonly missing: readonly { readonly id: RegisterId; readonly count: number }[] }
  | { readonly kind: 'noClearGap' }
  /** `harder` is clearly less well recognised than each of `easier`. */
  | { readonly kind: 'clearGap'; readonly harder: RegisterScore; readonly easier: readonly RegisterScore[] }

export function earScore(answers: EarLog): EarScore {
  return {
    right: answers.filter(({ asked, chosen }) => asked === chosen).length,
    total: answers.length,
    median: medianOf(answers.flatMap(({ ms }) => ms ?? [])),
  }
}

export const rate = ({ right, total }: Score) => (total === 0 ? 0 : right / total)

/**
 * Answers for which each register had the same odds, whatever the interval:
 * neither lessons nor focused practice. With the low notes on, those given
 * while they were off would weigh on the other registers only.
 */
function evenlyDrawn(log: EarLog, lowNotes: boolean): EarLog {
  return log.filter(
    (answer) => (answer.source === 'daily' || answer.source === 'free') && (answer.lowNotes || !lowNotes),
  )
}

/** With another sound, a register could be harder because of the sound itself. */
const comparable = (log: EarLog, lowNotes: boolean) =>
  evenlyDrawn(log, lowNotes).filter(({ sound }) => sound === CURRENT_SOUND)

/** Whether answers are left out of the comparison only because the sound has changed since. */
export const soundChanged = (log: EarLog, lowNotes: boolean) =>
  evenlyDrawn(log, lowNotes).some(({ sound }) => sound !== CURRENT_SOUND)

const inRegister = (log: EarLog, id: RegisterId) => log.filter(({ lower }) => registerOf(lower) === id)

/** `lowNotes`: the current setting, which says how many registers there are to compare. */
export function registerScores(log: EarLog, lowNotes: boolean): RegisterScore[] {
  const answers = comparable(log, lowNotes)
  return (lowNotes ? ALL_REGISTERS : UPPER_REGISTERS).map((id) => ({ id, ...earScore(inRegister(answers, id)) }))
}

/** What can be honestly said about the registers. */
export function registerFinding(log: EarLog, lowNotes: boolean): RegisterFinding {
  const scores = registerScores(log, lowNotes)
  const missing = scores
    .filter(({ total }) => total < MIN_REGISTER_ANSWERS)
    .map(({ id, total }) => ({ id, count: MIN_REGISTER_ANSWERS - total }))
  if (missing.length > 0) return { kind: 'tooFew', missing }

  const answers = comparable(log, lowNotes)
  const gaps = scores
    .flatMap((harder) => scores.map((easier) => ({ harder, easier })))
    .filter(({ harder, easier }) => rate(easier) - rate(harder) >= MIN_GAP)
    .map((pair) => {
      const strata = INTERVALS.map(({ id }) => {
        const same = answers.filter(({ asked }) => asked === id)
        return [earScore(inRegister(same, pair.easier.id)), earScore(inRegister(same, pair.harder.id))] as const
      })
      return { ...pair, overall: compareRates(pair.easier, pair.harder), within: compareWithin(strata) }
    })
    .filter(({ overall, within }) => within.z > 0 && Math.max(overall.p, within.p) < CLEAR_P)
    .sort((a, b) => a.overall.p - b.overall.p)
  const harder = gaps[0]?.harder
  if (!harder) return { kind: 'noClearGap' }
  return { kind: 'clearGap', harder, easier: gaps.filter((gap) => gap.harder === harder).map(({ easier }) => easier) }
}

/** Answers with every choice of the level on offer: the others are easier, and counted apart. */
export function fullChoice(log: EarLog): EarLog {
  return log.filter(({ source }) => source !== 'pair' && source !== 'lesson')
}

export interface IntervalScore extends EarScore {
  readonly id: IntervalId
}

/** Intervals asked, best to worst. Those with too few answers to be ranked come last. */
export function intervalScores(log: EarLog): IntervalScore[] {
  const enough = ({ total }: Score) => total >= MIN_ATTEMPTS
  return INTERVALS.map(({ id }) => ({ id, ...earScore(log.filter(({ asked }) => asked === id)) }))
    .filter(({ total }) => total > 0)
    .sort((a, b) => Number(enough(b)) - Number(enough(a)) || (enough(a) ? rate(b) - rate(a) : 0) || b.total - a.total)
}

export const directionScore = (log: EarLog, direction: Direction) =>
  earScore(log.filter((answer) => answer.direction === direction))

export interface Confusion {
  readonly asked: IntervalId
  readonly chosen: IntervalId
  readonly count: number
  /** Times `asked` was asked. */
  readonly total: number
}

/** A habit rather than an accident. */
const MIN_CONFUSIONS = 3
const MIN_CONFUSION_RATE = 0.15

/** Pairs often mistaken, most frequent first, each with one or both ways round. */
export function confusedPairs(log: EarLog): (readonly [Confusion, ...Confusion[]])[] {
  const pairs = new Map<string, Confusion[]>()
  for (const { id: asked } of INTERVALS) {
    const answers = log.filter((answer) => answer.asked === asked)
    for (const { id: chosen } of INTERVALS) {
      const count = answers.filter((answer) => answer.chosen === chosen).length
      const total = answers.length
      if (chosen === asked || count < MIN_CONFUSIONS || count / total < MIN_CONFUSION_RATE) continue
      const key = [asked, chosen].sort().join('/')
      pairs.set(key, [...(pairs.get(key) ?? []), { asked, chosen, count, total }])
    }
  }
  const size = (pair: readonly Confusion[]) => pair.reduce((sum, { count }) => sum + count, 0)
  return [...pairs.values()]
    .map((pair) => pair.sort((a, b) => b.count - a.count) as [Confusion, ...Confusion[]])
    .sort((a, b) => size(b) - size(a))
}
