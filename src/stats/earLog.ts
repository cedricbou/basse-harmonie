// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { Direction, IntervalId } from '../core/interval'
import { HIGHEST_MIDI, LOWEST_MIDI } from '../core/fretboard'
import { earChoices } from '../exercises'
import { readObject, removeKey, writeObject, type KeyValueStorage } from './storage'

export const EAR_LOG_KEY = 'basse-harmonie:ear'
export const EAR_LOG_VERSION = 1
/** Older answers are dropped, so that the findings follow progress. */
export const EAR_LOG_LIMIT = 1000

/**
 * Version of the synth's sound, noted with each answer: a sound that carries
 * low notes better or worse changes how hard each register is. Add one when the
 * sound changes: the registers are then compared afresh, and nothing is lost.
 * 1 was dull in the low register, with overlapping notes; 2 is "round".
 */
export const CURRENT_SOUND = 2
/** Answers without a version were given before versions existed. */
const FIRST_SOUND = 1

/**
 * - daily, free: choices and notes of the settings.
 * - register: free practice in a single register, with every choice of the level.
 * - pair: free practice of two intervals, the only choices.
 * - lesson: quiz of a lesson, limited to its intervals.
 */
export type EarSource = 'daily' | 'free' | 'register' | 'pair' | 'lesson'
const SOURCES: readonly EarSource[] = ['daily', 'free', 'register', 'pair', 'lesson']

/** One answer by ear. 4A stands for the tritone, whatever its spelling. */
export interface EarAnswer {
  /** Local day, see `localDay`. */
  readonly day: number
  readonly asked: IntervalId
  readonly chosen: IntervalId
  readonly direction: Direction
  /** Lower of the two notes. */
  readonly lower: number
  /** Response time, null when unknown. */
  readonly ms: number | null
  readonly source: EarSource
  /** Whether the low register could be drawn. */
  readonly lowNotes: boolean
  /** Sound it was heard with, see `CURRENT_SOUND`. */
  readonly sound: number
}

/** Oldest first. */
export type EarLog = readonly EarAnswer[]

const INTERVAL_IDS = earChoices('N3')

/**
 * [day, asked, chosen, direction, lower, ms, source, lowNotes, sound?]
 *
 * Versions of the app older than `sound` read the first eight and ignore the
 * rest. If one saves the log again, the answers stay, as given with the first sound.
 */
function parseAnswer(row: unknown): EarAnswer[] {
  if (!Array.isArray(row)) return []
  const [day, asked, chosen, direction, lower, ms, source, lowNotes, sound] = row as unknown[]
  const valid =
    Number.isSafeInteger(day) &&
    // The range of Date: a day beyond it could not be displayed.
    Math.abs(day as number) < 1e8 &&
    INTERVAL_IDS.includes(asked as IntervalId) &&
    INTERVAL_IDS.includes(chosen as IntervalId) &&
    (direction === 'asc' || direction === 'desc') &&
    Number.isSafeInteger(lower) &&
    (lower as number) >= LOWEST_MIDI &&
    (lower as number) <= HIGHEST_MIDI &&
    SOURCES.includes(source as EarSource)
  if (!valid) return []
  return [{
    day: day as number,
    asked: asked as IntervalId,
    chosen: chosen as IntervalId,
    direction,
    lower: lower as number,
    ms: Number.isSafeInteger(ms) && (ms as number) >= 0 ? (ms as number) : null,
    source: source as EarSource,
    lowNotes: lowNotes === 1,
    sound: Number.isSafeInteger(sound) && (sound as number) > FIRST_SOUND ? (sound as number) : FIRST_SOUND,
  }]
}

/** Never throws. Invalid answers are dropped, the rest is kept. */
export function loadEarLog(storage: KeyValueStorage | null): EarLog {
  const raw = readObject(storage, EAR_LOG_KEY)
  if (raw?.version !== EAR_LOG_VERSION || !Array.isArray(raw.answers)) return []
  return raw.answers.flatMap(parseAnswer).slice(-EAR_LOG_LIMIT)
}

/** Never throws. Returns false if nothing was saved. */
export function saveEarLog(storage: KeyValueStorage | null, log: EarLog): boolean {
  const answers = log.map((a) => [
    a.day, a.asked, a.chosen, a.direction, a.lower, a.ms, a.source, a.lowNotes ? 1 : 0,
    ...(a.sound === FIRST_SOUND ? [] : [a.sound]),
  ])
  return writeObject(storage, EAR_LOG_KEY, { version: EAR_LOG_VERSION, answers })
}

export function resetEarLog(storage: KeyValueStorage | null): EarLog {
  removeKey(storage, EAR_LOG_KEY)
  return []
}

export function addEarAnswer(log: EarLog, answer: EarAnswer): EarLog {
  const ms = answer.ms === null ? null : Math.round(answer.ms)
  return [...log, { ...answer, ms }].slice(-EAR_LOG_LIMIT)
}
