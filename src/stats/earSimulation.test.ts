// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, test } from 'vitest'
import type { DirectionSetting, LevelId } from '../core/levels'
import { lowerMidi, registerOf, type RegisterId } from '../core/register'
import { earInterval } from '../exercises'
import { cardKey, cardOf, type Cards } from '../review'
import { createRng, createSession, earChoicesOf, sessionReducer, type SessionConfig } from '../session'
import { addEarAnswer, CURRENT_SOUND, registerFinding, type EarLog } from '.'

const DAYS = 60

/**
 * One player over 60 days: a daily session, then free practice by ear, looking
 * at the finding after each day. Some intervals are harder than others, and
 * `odds` gives the average rate of right answers in each register.
 */
function simulate(
  { level, direction, free }: { level: LevelId; direction: DirectionSetting; free: number },
  odds: Record<RegisterId, number>,
  seed: number,
): { harder: RegisterId; day: number; answers: number } | null {
  const rng = createRng(seed)
  const base = { level, direction }
  const ease = new Map<string, number>()
  let cards: Cards = {}
  let log: EarLog = []
  for (let day = 0; day < DAYS; day++) {
    const today = 20_000 + day
    const sessions: [SessionConfig, number][] = [
      [{ ...base, mode: 'daily', ear: true }, 15],
      [{ ...base, mode: 'free', exercise: 'ear' }, free],
    ]
    for (const [config, count] of sessions) {
      if (count === 0) continue
      let state = createSession(config, { seed: Math.floor(rng() * 2 ** 32), now: 0, cards, today })
      for (let i = 0; i < count && state.status !== 'finished'; i++) {
        const { exercise, question } = state.current
        state = sessionReducer(state, { type: 'heard' })
        const lower = lowerMidi(question)
        const asked = earInterval(question.interval)
        // From 15 points easier to 15 points harder than average.
        if (!ease.has(asked)) ease.set(asked, (rng() - 0.5) * 0.3)
        const isEar = exercise === 'ear'
        const right = rng() < (isEar ? Math.min(0.98, odds[registerOf(lower)] + ease.get(asked)!) : 0.85)
        const chosen = right ? asked : earChoicesOf(config).find((id) => id !== asked)!
        const key = cardKey(cardOf(state.current))
        if (isEar) {
          state = sessionReducer(state, { type: 'answer', answer: { exercise, interval: chosen }, now: 1000, cards, today })
          cards = { ...cards, [key]: state.results.at(-1)!.after }
          log = addEarAnswer(log, {
            day: today, asked, chosen, direction: question.direction, lower, ms: 1000, source: config.mode === 'daily' ? 'daily' : 'free', lowNotes: true, sound: CURRENT_SOUND,
          })
          state = sessionReducer(state, { type: 'next', now: 0, cards, today })
        } else {
          // The other exercises do not matter here: only their place in the session.
          state = { ...state, status: 'answered' }
          state = sessionReducer(state, { type: 'next', now: 0, cards, today })
        }
      }
    }
    const finding = registerFinding(log, true)
    if (finding.kind === 'clearGap') return { harder: finding.harder.id, day: day + 1, answers: log.length }
  }
  return null
}

/*
 * With 500 players of each profile, in order: 1.2 %, 3.2 % and 2.6 % are ever
 * told, wrongly, that a register is harder. 60 % against 85 % is found for
 * 83 %, 100 % and 99.8 % of them, after 124, 152 and 167 answers (median), on
 * days 33, 11 and 7. To print them again: EAR_RUNS=500 npx vitest run earSimulation
 */
const RUNS = Number(process.env.EAR_RUNS ?? 40)
const PROFILES = [
  { level: 'N1', direction: 'asc', free: 0 },
  { level: 'N2', direction: 'mixed', free: 10 },
  { level: 'N3', direction: 'mixed', free: 20 },
] as const

test.each(PROFILES)('$level $direction, $free free questions a day: no false alarm, and a real gap is found', (profile) => {
  const equal = Array.from({ length: RUNS }, (_, seed) => simulate(profile, { low: 0.78, mid: 0.78, high: 0.78 }, seed))
  const weak = Array.from({ length: RUNS }, (_, seed) => simulate(profile, { low: 0.6, mid: 0.85, high: 0.85 }, seed))
  const alarms = equal.filter((found) => found !== null).length / RUNS
  const found = weak.filter((result) => result?.harder === 'low')
  const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
  if (process.env.EAR_RUNS) {
    console.log(JSON.stringify({
      ...profile,
      alarms,
      found: found.length / RUNS,
      wrong: weak.filter((result) => result && result.harder !== 'low').length,
      answers: median(found.map((result) => result!.answers)),
      day: median(found.map((result) => result!.day)),
    }))
  }
  expect(alarms).toBeLessThanOrEqual(0.05)
  expect(found.length / RUNS).toBeGreaterThan(0.7)
}, 600_000)
