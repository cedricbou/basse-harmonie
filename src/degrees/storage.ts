// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { SCALE_MODES, type ScaleMode } from '../core/degree'
import { LEVEL_LABELS, type LevelId } from '../core/levels'
import { readObject, removeKey, writeObject, type KeyValueStorage } from '../stats/storage'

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
}

export const EMPTY_DEGREES: DegreesData = { mode: 'major', level: 'N1' }

/** Whether there are results to erase, besides the last choices. To complete once there are some. */
export const hasDegreesResults = (_: DegreesData): boolean => false

/** Never throws. Each invalid field falls back to its default. */
export function loadDegrees(storage: KeyValueStorage | null): DegreesData {
  const raw = readObject(storage, DEGREES_KEY)
  if (raw?.version !== DEGREES_VERSION) return EMPTY_DEGREES
  const { mode, level } = raw
  return {
    mode: SCALE_MODES.includes(mode as ScaleMode) ? (mode as ScaleMode) : EMPTY_DEGREES.mode,
    level: Object.keys(LEVEL_LABELS).includes(level as LevelId) ? (level as LevelId) : EMPTY_DEGREES.level,
  }
}

/** Never throws. Returns false if nothing was saved. */
export function saveDegrees(storage: KeyValueStorage | null, data: DegreesData): boolean {
  return writeObject(storage, DEGREES_KEY, { ...data, version: DEGREES_VERSION })
}

export function resetDegrees(storage: KeyValueStorage | null): DegreesData {
  removeKey(storage, DEGREES_KEY)
  return EMPTY_DEGREES
}
