// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { SCALE_MODES, TONICS, type ScaleMode } from '../core/degree'
import { LEVEL_LABELS, type LevelId } from '../core/levels'

/** Pitch class of a tonic, 0 (C) to 11 (B): its place in `TONICS[mode]`. Saved: it never changes. */
export type TonicId = number

export const TONIC_IDS: readonly TonicId[] = TONICS.major.map((_, id) => id)

export const isTonicId = (value: unknown): value is TonicId => TONIC_IDS.includes(value as TonicId)

/** Right answers out of `SERIES_LENGTH` for a key to be passed. */
export const PASS_SCORE = 12
/** Different keys to pass for a level to be passed. */
export const KEYS_TO_PASS = 3

/** Steps round the circle of fifths, from C major or A minor: 0 to 11. */
const place = (mode: ScaleMode, id: TonicId) => ((mode === 'minor' ? id + 3 : id) * 7) % 12

/** Sharps or flats of a key. */
export const accidentals = (mode: ScaleMode, id: TonicId) => Math.min(place(mode, id), 12 - place(mode, id))

function distance(mode: ScaleMode, a: TonicId, b: TonicId) {
  const steps = Math.abs(place(mode, a) - place(mode, b))
  return Math.min(steps, 12 - steps)
}

/** Beyond this, two keys are different enough: the easier one is better. */
const APART = 2

/** Another key to work on: not passed, away from the others on the circle of fifths, then the easiest. */
export function suggestTonic(mode: ScaleMode, passed: readonly TonicId[], current: TonicId): TonicId {
  const others = TONIC_IDS.filter((id) => id !== current)
  const left = others.filter((id) => !passed.includes(id))
  const spread = (id: TonicId) => Math.min(APART, ...[...passed, current].map((other) => distance(mode, id, other)))
  return [...(left.length > 0 ? left : others)].sort(
    (a, b) => spread(b) - spread(a) || accidentals(mode, a) - accidentals(mode, b) || place(mode, a) - place(mode, b),
  )[0]!
}

export interface Stage {
  readonly mode: ScaleMode
  readonly level: LevelId
}

const LEVELS = Object.keys(LEVEL_LABELS) as LevelId[]

/** What to work on next: this stage until passed, then the next levels, then the other mode. Null when all is passed. */
export function nextStage({ mode, level }: Stage, isPassed: (stage: Stage) => boolean): Stage | null {
  const others = SCALE_MODES.filter((other) => other !== mode)
  const stages = [
    ...LEVELS.slice(LEVELS.indexOf(level)).map((id) => ({ mode, level: id })),
    ...others.flatMap((other) => LEVELS.map((id) => ({ mode: other, level: id }))),
    ...LEVELS.map((id) => ({ mode, level: id })),
  ]
  return stages.find((stage) => !isPassed(stage)) ?? null
}
