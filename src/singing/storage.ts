// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { LEVEL_LABELS, type LevelId } from '../core/levels'
import { readObject, removeKey, writeObject, type KeyValueStorage } from '../stats/storage'

export const SINGING_KEY = 'basse-harmonie:singing'
export const SINGING_VERSION = 1

/**
 * Everything the singing exercise remembers.
 *
 * To extend it, add a field here, its default to `EMPTY_SINGING`, and its check
 * to `loadSinging`: older data does not have it, and an invalid value must only
 * lose itself. Never bump the version: it would erase everything.
 */
export interface SingingData {
  /** Last choice. */
  readonly level: LevelId
}

export const EMPTY_SINGING: SingingData = { level: 'N1' }

/** Whether there are results to erase, besides the last choices. To complete once there are some. */
export const hasSingingResults = (_: SingingData): boolean => false

/** Never throws. Each invalid field falls back to its default. */
export function loadSinging(storage: KeyValueStorage | null): SingingData {
  const raw = readObject(storage, SINGING_KEY)
  if (raw?.version !== SINGING_VERSION) return EMPTY_SINGING
  const { level } = raw
  return { level: Object.keys(LEVEL_LABELS).includes(level as LevelId) ? (level as LevelId) : EMPTY_SINGING.level }
}

/** Never throws. Returns false if nothing was saved. */
export function saveSinging(storage: KeyValueStorage | null, data: SingingData): boolean {
  return writeObject(storage, SINGING_KEY, { ...data, version: SINGING_VERSION })
}

export function resetSinging(storage: KeyValueStorage | null): SingingData {
  removeKey(storage, SINGING_KEY)
  return EMPTY_SINGING
}
