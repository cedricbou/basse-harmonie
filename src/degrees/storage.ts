// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { levelChoices, levelDegrees, SCALE_MODES, type DegreeId, type ScaleMode } from '../core/degree'
import { LEVEL_LABELS, type LevelId } from '../core/levels'
import { asObject, readObject, removeKey, writeObject, type KeyValueStorage } from '../stats/storage'
import { isTonicId, TONIC_IDS, type Stage, type TonicId } from './keys'
import { ANSWERS_LIMIT, stageKey, type StageKey, type StageResults } from './results'
import { SERIES_LENGTH, type DegreeAnswer } from './series'

export const DEGREES_KEY = 'basse-harmonie:degrees'
export const DEGREES_VERSION = 1

/**
 * Everything the functional ear remembers.
 *
 * To extend it, add a field here, its default to `EMPTY_DEGREES`, and its check
 * to `loadDegrees`: older data does not have it, and an invalid value must only
 * lose itself. Never bump the version: it would erase everything.
 */
export interface DegreesData {
  /** Last choices. */
  readonly mode: ScaleMode
  readonly level: LevelId
  readonly tonic: TonicId
  /** Plays the way back to the tonic after each answer. */
  readonly autoResolve: boolean
  /** Whether the player was told to try without the drone: said only once. */
  readonly toldInnerTonic: boolean
  readonly results: Readonly<Partial<Record<StageKey, StageResults>>>
}

export const EMPTY_DEGREES: DegreesData = {
  mode: 'major',
  level: 'N1',
  tonic: 0,
  autoResolve: true,
  toldInnerTonic: false,
  results: {},
}

/** Whether there are results to erase, besides the last choices. */
export const hasDegreesResults = ({ results }: DegreesData): boolean =>
  Object.values(results).some(({ answers, best }) => answers.length > 0 || Object.keys(best).length > 0)

/** [asked, chosen, ms] */
function parseAnswer(row: unknown, { mode, level }: Stage): DegreeAnswer[] {
  if (!Array.isArray(row)) return []
  const [asked, chosen, ms] = row as unknown[]
  if (!levelDegrees(mode, level).includes(asked as DegreeId)) return []
  if (!levelChoices(mode, level).includes(chosen as DegreeId)) return []
  const known = Number.isSafeInteger(ms) && (ms as number) >= 0
  return [{ asked: asked as DegreeId, chosen: chosen as DegreeId, ms: known ? (ms as number) : null }]
}

function parseResults(value: unknown): DegreesData['results'] {
  const raw = asObject(value) ?? {}
  const results: Partial<Record<StageKey, StageResults>> = {}
  for (const mode of SCALE_MODES) {
    for (const level of Object.keys(LEVEL_LABELS) as LevelId[]) {
      const key = stageKey({ mode, level })
      const saved = asObject(raw[key])
      if (!saved) continue
      const answers = (Array.isArray(saved.answers) ? saved.answers : [])
        .flatMap((row) => parseAnswer(row, { mode, level }))
        .slice(-ANSWERS_LIMIT)
      const scores = asObject(saved.best) ?? {}
      const best: Partial<Record<TonicId, number>> = {}
      for (const tonic of TONIC_IDS) {
        const score = scores[tonic]
        if (Number.isInteger(score) && (score as number) >= 0 && (score as number) <= SERIES_LENGTH) best[tonic] = score as number
      }
      results[key] = { answers, best }
    }
  }
  return results
}

/** Never throws. Each invalid field falls back to its default. */
export function loadDegrees(storage: KeyValueStorage | null): DegreesData {
  const raw = readObject(storage, DEGREES_KEY)
  if (raw?.version !== DEGREES_VERSION) return EMPTY_DEGREES
  const { mode, level, tonic, autoResolve, toldInnerTonic, results } = raw
  return {
    mode: SCALE_MODES.includes(mode as ScaleMode) ? (mode as ScaleMode) : EMPTY_DEGREES.mode,
    level: Object.keys(LEVEL_LABELS).includes(level as LevelId) ? (level as LevelId) : EMPTY_DEGREES.level,
    tonic: isTonicId(tonic) ? tonic : EMPTY_DEGREES.tonic,
    autoResolve: typeof autoResolve === 'boolean' ? autoResolve : EMPTY_DEGREES.autoResolve,
    toldInnerTonic: toldInnerTonic === true,
    results: parseResults(results),
  }
}

/** Never throws. Returns false if nothing was saved. */
export function saveDegrees(storage: KeyValueStorage | null, data: DegreesData): boolean {
  const results = Object.fromEntries(
    Object.entries(data.results).map(([key, { answers, best }]) => [
      key,
      { answers: answers.map(({ asked, chosen, ms }) => [asked, chosen, ms]), best },
    ]),
  )
  return writeObject(storage, DEGREES_KEY, { ...data, results, version: DEGREES_VERSION })
}

/** Erases the results, not the last choices. */
export function resetDegrees(storage: KeyValueStorage | null, data: DegreesData): DegreesData {
  const kept = { ...data, results: {} }
  // First, in case nothing can be written any more.
  removeKey(storage, DEGREES_KEY)
  saveDegrees(storage, kept)
  return kept
}
