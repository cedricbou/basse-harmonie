// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { levelChoices, SCALE_MODES, type DegreeId, type ScaleMode } from '../core/degree'
import type { Direction, IntervalId } from '../core/interval'
import { directionsFor, LEVEL_INTERVALS, type DirectionSetting, type LevelId } from '../core/levels'
import { earInterval } from '../exercises'

/** What is asked, whatever the notes. A tritone is always `4A` and a tonic always `1`: the voice does not tell them apart. */
export type SingingItem =
  | { readonly kind: 'interval'; readonly interval: IntervalId; readonly direction: Direction }
  | { readonly kind: 'degree'; readonly scale: ScaleMode; readonly degree: DegreeId }

/** Saved: it never changes. */
export const itemKey = (item: SingingItem): string =>
  item.kind === 'interval' ? `i:${item.interval}:${item.direction}` : `d:${item.scale}:${item.degree}`

export const intervalItems = (level: LevelId, direction: DirectionSetting): readonly SingingItem[] =>
  directionsFor(direction).flatMap((way) =>
    [...new Set(LEVEL_INTERVALS[level].map(earInterval))].map((interval) => ({ kind: 'interval' as const, interval, direction: way })),
  )

export const degreeItems = (scale: ScaleMode, level: LevelId): readonly SingingItem[] =>
  levelChoices(scale, level).map((degree) => ({ kind: 'degree', scale, degree }))

export const ALL_ITEMS: readonly SingingItem[] = [
  ...intervalItems('N3', 'mixed'),
  ...SCALE_MODES.flatMap((scale) => degreeItems(scale, 'N3')),
]

const BY_KEY = new Map(ALL_ITEMS.map((item) => [itemKey(item), item]))

export const itemOfKey = (key: string): SingingItem | null => BY_KEY.get(key) ?? null
