// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { Rng } from '../core/generator'
import { itemKey, type SingingItem } from './items'

/** What the user says of their own singing. Saved: an id never changes. */
export type Assessment = 'right' | 'near' | 'again'
export const ASSESSMENTS: readonly Assessment[] = ['right', 'near', 'again']

const WEIGHTS: Record<Assessment, number> = { right: 1, near: 2, again: 4 }
const UNSEEN = 1.5
/** For the degree 1: its drone gives it away. Still asked, to tune in to it, but less often. */
const GIVEN_AWAY = 0.25

/** Chances to be asked, from the last self-assessment. Not spaced repetition: nothing is ever due. */
export const weightOf = (item: SingingItem, last: Assessment | undefined): number =>
  (last ? WEIGHTS[last] : UNSEEN) * (item.kind === 'degree' && item.degree === '1' ? GIVEN_AWAY : 1)

/** Never the same twice in a row, unless it is the only one. */
export function pickItem(
  items: readonly SingingItem[],
  lastOf: (key: string) => Assessment | undefined,
  previous: SingingItem | null,
  rng: Rng,
): SingingItem {
  const others = items.filter((item) => !previous || itemKey(item) !== itemKey(previous))
  const choices = others.length > 0 ? others : items
  const weights = choices.map((item) => weightOf(item, lastOf(itemKey(item))))
  let left = rng() * weights.reduce((sum, weight) => sum + weight, 0)
  return choices.find((_, i) => (left -= weights[i]!) < 0) ?? choices.at(-1)!
}
