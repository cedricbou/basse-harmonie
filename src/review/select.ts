// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { pick, type Rng } from '../core/generator'
import type { IntervalId } from '../core/interval'
import { directionsFor, type DirectionSetting, type LevelId } from '../core/levels'
import { earInterval, type Card, type ExerciseId } from '../exercises'
import { shuffle } from '../session/random'
import { cardKey, cardPool } from './cards'
import { isDue, type Cards } from './schedule'

export const DAILY_TOTAL = 15
/** More due cards than this is a backlog, to be absorbed first. */
const DAILY_DUE = 8
/** Free practice: a card stays away for this many questions. */
export const FREE_GAP = 5
/** Free practice: relative odds of each group, when it has cards. */
const FREE_ODDS = { due: 3, fresh: 1, upkeep: 1 }

const DAILY_EXERCISES: readonly ExerciseId[] = ['spelling', 'staff', 'fretboard', 'ear']

export interface Selection {
  readonly cards: Cards
  readonly level: LevelId
  readonly direction: DirectionSetting
  readonly today: number
}

/**
 * How many cards of each group to aim for: 8 due, 4 new and 3 known. As reviews
 * pile up, they take the place of known cards first, then of new ones, which
 * become rare beyond two sessions of backlog. Best effort, unlike the split
 * between exercises.
 */
export function dailyTargets(due: number, today: number): { due: number; fresh: number; upkeep: number } {
  if (due <= DAILY_DUE) return { due: 8, fresh: 4, upkeep: 3 }
  if (due <= DAILY_TOTAL) return { due: 12, fresh: 2, upkeep: 1 }
  const fresh = due <= 2 * DAILY_TOTAL || today % 5 === 0 ? 1 : 0
  return { due: DAILY_TOTAL - fresh, fresh, upkeep: 0 }
}

/** Questions per exercise. With the ear, the one that gets 3 changes every day. */
export function dailyQuotas(today: number, ear: boolean): ReadonlyMap<ExerciseId, number> {
  const exercises = DAILY_EXERCISES.filter((id) => ear || id !== 'ear')
  const count = Math.ceil(DAILY_TOTAL / exercises.length)
  const lighter = exercises.length * count > DAILY_TOTAL ? today % exercises.length : -1
  return new Map(exercises.map((id, i) => [id, i === lighter ? count - 1 : count]))
}

/** Cards of the current level and direction waiting for a review. */
export function dueCards({ cards, level, direction, today }: Selection, exercises?: readonly ExerciseId[]): Card[] {
  return cardPool(level, direction, exercises).filter((card) => isDue(cards[cardKey(card)], today))
}

/**
 * The pool in three groups, ties in random order:
 * - due: lowest box first, then most overdue;
 * - fresh: never asked, natural starts first, then intervals least introduced;
 * - upkeep: known and not due yet.
 */
function groupCards({ cards, level, direction, today }: Selection, exercises: readonly ExerciseId[], rng: Rng) {
  const pool = shuffle(cardPool(level, direction, exercises), rng)
  const stateOf = (card: Card) => cards[cardKey(card)]
  const altered = (card: Card) => Math.abs(card.start?.accidental ?? 0)

  const introduced = new Map<string, number>()
  const family = (card: Card) => `${card.exercise}/${card.interval}/${card.direction}`
  const introduce = (card: Card) => {
    const rank = introduced.get(family(card)) ?? 0
    introduced.set(family(card), rank + 1)
    return rank
  }
  pool.filter(stateOf).forEach(introduce)

  return {
    due: pool
      .filter((card) => isDue(stateOf(card), today))
      .sort((a, b) => stateOf(a)!.box - stateOf(b)!.box || stateOf(a)!.due - stateOf(b)!.due),
    fresh: pool
      .filter((card) => !stateOf(card))
      .sort((a, b) => altered(a) - altered(b))
      .map((card) => ({ card, rank: introduce(card) }))
      .sort((a, b) => altered(a.card) - altered(b.card) || a.rank - b.rank)
      .map(({ card }) => card),
    upkeep: pool.filter((card) => stateOf(card) && !isDue(stateOf(card), today)),
  }
}

/** Could these be the same start, interval and direction? By ear, the start is not known yet. */
function looksAlike(a: Card, b: Card): boolean {
  return (
    a.direction === b.direction &&
    earInterval(a.interval) === earInterval(b.interval) &&
    (!a.start ||
      !b.start ||
      (a.start.letter === b.start.letter && a.start.accidental === b.start.accidental))
  )
}

/** Shuffles, keeping lookalikes apart. */
function arrange(chosen: readonly Card[], rng: Rng): Card[] {
  let result: Card[] = []
  for (let attempt = 0; attempt < 100; attempt++) {
    const left = shuffle(chosen, rng)
    result = []
    while (left.length > 0) {
      const last = result.at(-1)
      const i = last ? left.findIndex((card) => !looksAlike(last, card)) : 0
      if (i < 0) break
      result.push(...left.splice(i, 1))
    }
    if (left.length === 0) return result
    result.push(...left)
  }
  return result
}

/** The cards of a daily session, all different, in order. */
export function planDaily(selection: Selection & { readonly ear: boolean }, rng: Rng): Card[] {
  const left = new Map(dailyQuotas(selection.today, selection.ear))
  const { due, fresh, upkeep } = groupCards(selection, [...left.keys()], rng)
  const chosen = new Set<Card>()
  const take = (from: readonly Card[], count = Infinity) => {
    for (const card of from) {
      const room = left.get(card.exercise)!
      if (count === 0) return
      if (room === 0 || chosen.has(card)) continue
      chosen.add(card)
      left.set(card.exercise, room - 1)
      count--
    }
  }
  const targets = dailyTargets(due.length, selection.today)
  // New cards first: due ones would fill the exercises they belong to.
  take(fresh, targets.fresh)
  take(due, targets.due)
  take(upkeep, targets.upkeep)
  // Whatever is still missing: new cards only as a last resort.
  take(due)
  take(upkeep)
  take(fresh)
  return arrange([...chosen], rng)
}

/** One of two intervals, at even odds each time so that the next one cannot be guessed. */
export function pickPair(pair: readonly [IntervalId, IntervalId], direction: DirectionSetting, rng: Rng): Card {
  return { exercise: 'ear', interval: pick(pair, rng), direction: pick(directionsFor(direction), rng), start: null }
}

/** Next card of a free practice. `recent`: the cards just asked, latest last. */
export function pickFree(
  selection: Selection & { readonly exercise: ExerciseId; readonly recent: readonly Card[] },
  rng: Rng,
): Card {
  const groups = groupCards(selection, [selection.exercise], rng)
  const size = groups.due.length + groups.fresh.length + groups.upkeep.length
  // Always leaves two cards or more, or the next one could be guessed.
  const gap = Math.min(FREE_GAP, size - 2)
  const away = new Set(selection.recent.slice(-gap).map(cardKey))
  const options = (Object.keys(FREE_ODDS) as (keyof typeof FREE_ODDS)[])
    .map((id) => ({ odds: FREE_ODDS[id], cards: groups[id].filter((card) => !away.has(cardKey(card))) }))
    .filter(({ cards }) => cards.length > 0)

  let remaining = rng() * options.reduce((sum, { odds }) => sum + odds, 0)
  const group = options.find(({ odds }) => (remaining -= odds) < 0) ?? options.at(-1)!
  return group.cards[0]!
}
