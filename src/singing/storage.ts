// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { SCALE_MODES, TONICS, type ScaleMode } from '../core/degree'
import { DIRECTION_LABELS, LEVEL_LABELS, type DirectionSetting, type LevelId } from '../core/levels'
import { asObject, readObject, removeKey, writeObject, type KeyValueStorage } from '../stats/storage'
import { ALL_ITEMS, degreeItems, intervalItems, itemKey, type SingingItem } from './items'
import { isVocalRange, type VocalRange } from './range'
import { ASSESSMENTS, type Assessment } from './select'

export const SINGING_KEY = 'basse-harmonie:singing'
export const SINGING_VERSION = 1

export type SingingMode = 'degrees' | 'intervals'
export const SINGING_MODES: readonly SingingMode[] = ['degrees', 'intervals']

/** Last self-assessment, then how many times each: right, near, again. */
export type SingingResult = readonly [last: Assessment, right: number, near: number, again: number]

/**
 * Everything the singing exercise remembers.
 *
 * To extend it, add a field here, its default to `EMPTY_SINGING`, and its check
 * to `loadSinging`: older data does not have it, and an invalid value must only
 * lose itself. Never bump the version: it would erase everything.
 */
export interface SingingData {
  /** Last choices. This level is the one of the intervals. */
  readonly level: LevelId
  readonly mode: SingingMode
  readonly direction: DirectionSetting
  readonly degreeLevel: LevelId
  readonly scale: ScaleMode
  /** Index in `TONICS`, 0 for C. */
  readonly tonic: number
  /** Null until chosen. */
  readonly range: VocalRange | null
  /** The advice for the first check was read. */
  readonly hinted: boolean
  /** By item key: at most one per item, so it cannot grow for ever. */
  readonly results: Readonly<Partial<Record<string, SingingResult>>>
}

export const EMPTY_SINGING: SingingData = {
  level: 'N1',
  mode: 'degrees',
  direction: 'asc',
  degreeLevel: 'N1',
  scale: 'major',
  tonic: 0,
  range: null,
  hinted: false,
  results: {},
}

/** Whether there are results to erase, besides the last choices. */
export const hasSingingResults = ({ results }: SingingData): boolean => Object.keys(results).length > 0

export const lastOf = ({ results }: SingingData) => (key: string): Assessment | undefined => results[key]?.[0]

/** What the last choices ask for. */
export const chosenItems = ({ mode, scale, degreeLevel, level, direction }: SingingData): readonly SingingItem[] =>
  mode === 'degrees' ? degreeItems(scale, degreeLevel) : intervalItems(level, direction)

/** Items by their last self-assessment, in the usual order. */
export const itemsAt = (data: SingingData, assessment: Assessment): readonly SingingItem[] =>
  ALL_ITEMS.filter((item) => lastOf(data)(itemKey(item)) === assessment)

/** `replaced`: the answer just given to the same question, when it is changed. */
export function recordAssessment(data: SingingData, item: SingingItem, given: Assessment, replaced?: Assessment): SingingData {
  const key = itemKey(item)
  const [, ...counts] = data.results[key] ?? [given, 0, 0, 0]
  const [right, near, again] = ASSESSMENTS.map((id, i) =>
    Math.max(0, counts[i]! + Number(id === given) - Number(id === replaced)),
  ) as [number, number, number]
  return { ...data, results: { ...data.results, [key]: [given, right, near, again] } }
}

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0

function resultsOf(value: unknown): SingingData['results'] {
  const raw = asObject(value) ?? {}
  const results: Record<string, SingingResult> = {}
  for (const key of ALL_ITEMS.map(itemKey)) {
    const entry = raw[key]
    if (!Array.isArray(entry) || !ASSESSMENTS.includes(entry[0])) continue
    const [right, near, again] = [1, 2, 3].map((i) => (isCount(entry[i]) ? entry[i] : 0)) as [number, number, number]
    results[key] = [entry[0], right, near, again]
  }
  return results
}

/** Never throws. Each invalid field falls back to its default. */
export function loadSinging(storage: KeyValueStorage | null): SingingData {
  const raw = readObject(storage, SINGING_KEY)
  if (raw?.version !== SINGING_VERSION) return EMPTY_SINGING
  const { range } = raw
  const defaults = EMPTY_SINGING
  const levels = Object.keys(LEVEL_LABELS) as LevelId[]
  return {
    level: oneOf(raw.level, levels, defaults.level),
    mode: oneOf(raw.mode, SINGING_MODES, defaults.mode),
    direction: oneOf(raw.direction, Object.keys(DIRECTION_LABELS) as DirectionSetting[], defaults.direction),
    degreeLevel: oneOf(raw.degreeLevel, levels, defaults.degreeLevel),
    scale: oneOf(raw.scale, SCALE_MODES, defaults.scale),
    tonic: isCount(raw.tonic) && raw.tonic < TONICS.major.length ? raw.tonic : defaults.tonic,
    range: isVocalRange(range) ? { low: range.low, high: range.high } : null,
    hinted: raw.hinted === true,
    results: resultsOf(raw.results),
  }
}

/** Never throws. Returns false if nothing was saved. */
export function saveSinging(storage: KeyValueStorage | null, data: SingingData): boolean {
  return writeObject(storage, SINGING_KEY, { ...data, version: SINGING_VERSION })
}

/** Erases the results, not the last choices nor the vocal range. */
export function resetSinging(storage: KeyValueStorage | null, data: SingingData): SingingData {
  const kept = { ...data, results: {} }
  // First, in case nothing can be written any more.
  removeKey(storage, SINGING_KEY)
  saveSinging(storage, kept)
  return kept
}
