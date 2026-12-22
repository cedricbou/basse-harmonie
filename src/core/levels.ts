// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { INTERVALS, type Direction, type IntervalId } from './interval'

export type LevelId = 'N1' | 'N2' | 'N3'
export type DirectionSetting = Direction | 'mixed'

const N1: readonly IntervalId[] = ['3m', '3M', '5J', '8ve']
const N2: readonly IntervalId[] = [...N1, '4J', '7m', '7M']

/** Intervals of each level. Levels are cumulative. */
export const LEVEL_INTERVALS: Record<LevelId, readonly IntervalId[]> = {
  N1,
  N2,
  N3: INTERVALS.map((interval) => interval.id),
}

/** French labels. */
export const LEVEL_LABELS: Record<LevelId, string> = {
  N1: 'Niveau 1',
  N2: 'Niveau 2',
  N3: 'Niveau 3',
}

export const DIRECTION_LABELS: Record<DirectionSetting, string> = {
  asc: 'Ascendant',
  desc: 'Descendant',
  mixed: 'Mixte',
}

export function directionsFor(setting: DirectionSetting): readonly Direction[] {
  return setting === 'mixed' ? ['asc', 'desc'] : [setting]
}
