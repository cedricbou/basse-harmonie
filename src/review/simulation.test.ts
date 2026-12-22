// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, test } from 'vitest'
import type { DirectionSetting, LevelId } from '../core/levels'
import { createRng } from '../session'
import { cardKey, cardStatus, dueCards, isDue, planDaily, review, type Cards } from '.'

/** One daily session a day for a player right 85 % of the time, and fast 80 % of those. */
function simulate(level: LevelId, direction: DirectionSetting, seed: number) {
  const rng = createRng(seed)
  let cards: Cards = {}
  const log = []
  for (let today = 20_000; today < 20_000 + 60; today++) {
    const selection = { cards, level, direction, today }
    const backlog = dueCards(selection).length
    const plan = planDaily({ ...selection, ear: true }, rng)
    const mix = { due: 0, fresh: 0, upkeep: 0 }
    for (const card of plan) {
      const key = cardKey(card)
      const state = cards[key]
      mix[!state ? 'fresh' : isDue(state, today) ? 'due' : 'upkeep']++
      const correct = rng() < 0.85
      cards = { ...cards, [key]: review(state, { correct, fast: rng() < 0.8 }, today) }
    }
    log.push({ backlog, ...mix })
  }
  const statuses = Object.values(cards).map(cardStatus)
  return {
    log,
    seen: statuses.length,
    acquired: statuses.filter((status) => status === 'acquired').length,
  }
}

const average = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

/** Most days in a row without a new card. */
const longestPause = (fresh: readonly number[]) =>
  Math.max(...fresh.map((count) => (count === 0 ? '0' : ' ')).join('').split(' ').map((zeros) => zeros.length))

/*
 * Averages over 20 players, days 31 to 60, near 12 due, 1 new and 2 known cards
 * a day; about 90 cards seen and 58 acquired by day 60, with 24 still due.
 */
test.each([
  ['N1', 'asc'],
  ['N2', 'mixed'],
  ['N3', 'mixed'],
] as const)('60 days in %s %s: reviews neither pile up nor starve new cards', (level, direction) => {
  const runs = Array.from({ length: 8 }, (_, seed) => simulate(level, direction, seed))
  expect(Math.max(...runs.flatMap(({ log }) => log.map(({ backlog }) => backlog)))).toBeLessThan(45)
  expect(Math.max(...runs.map(({ log }) => longestPause(log.map(({ fresh }) => fresh))))).toBeLessThan(6)
  expect(average(runs.map(({ log }) => log.at(-1)!.backlog))).toBeLessThan(35)
  expect(average(runs.flatMap(({ log }) => log.slice(-30).map(({ fresh }) => fresh)))).toBeGreaterThan(0.8)
  expect(average(runs.map(({ seen }) => seen))).toBeGreaterThan(80)
  expect(average(runs.map(({ acquired }) => acquired))).toBeGreaterThan(50)
})
