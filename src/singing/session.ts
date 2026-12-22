// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { ScaleMode } from '../core/degree'
import type { Rng } from '../core/generator'
import { itemKey, type SingingItem } from './items'
import { singingQuestion, type SingingQuestion } from './question'
import type { VocalRange } from './range'
import { pickItem, type Assessment } from './select'
import type { SingingMode } from './storage'

export interface SingingConfig {
  readonly mode: SingingMode
  readonly items: readonly SingingItem[]
  readonly range: VocalRange
  readonly scale: ScaleMode
  readonly tonic: number
}

/**
 * `install`: the key settles, once per series. `reference`: the start note
 * plays, or the tonic when asked for. `imagine`: silence, to hear the target inside. `sing`: out loud, for as
 * long as wanted. `checked`: the target was played.
 */
export type SingingPhase = 'install' | 'reference' | 'imagine' | 'sing' | 'checked'

export interface SingingState {
  readonly config: SingingConfig
  readonly question: SingingQuestion
  readonly phase: SingingPhase
  /** Changes at each question and each new try: what comes late from another one is ignored. */
  readonly turn: number
  /** 0 for the only one that counts. */
  readonly attempt: number
  /** Of the first attempt. */
  readonly assessment: Assessment | null
  /** First attempts, in order. */
  readonly results: readonly { readonly item: SingingItem; readonly assessment: Assessment }[]
}

type LastOf = (key: string) => Assessment | undefined

export function createSinging(config: SingingConfig, lastOf: LastOf, rng: Rng): SingingState {
  const { mode, items, range, tonic } = config
  return {
    config,
    question: singingQuestion(pickItem(items, lastOf, null, rng), range, tonic, rng, null),
    phase: mode === 'degrees' ? 'install' : 'reference',
    turn: 0,
    attempt: 0,
    assessment: null,
    results: [],
  }
}

/** The drone is already the reference of a degree. */
const asked = ({ mode }: SingingConfig): SingingPhase => (mode === 'degrees' ? 'imagine' : 'reference')

/** What had to be heard first was. */
export const toImagine = (state: SingingState, turn: number): SingingState =>
  state.turn === turn && (state.phase === 'install' || state.phase === 'reference') ? { ...state, phase: 'imagine' } : state

/** The reference is played again: the silence starts over, but someone already singing goes on. */
export const hearAgain = (state: SingingState): SingingState =>
  state.phase === 'imagine' ? { ...state, phase: 'reference' } : state

/** Time to sing: the silence is over, or skipped. */
export const imagined = (state: SingingState, turn: number): SingingState =>
  state.turn === turn && state.phase !== 'checked' ? { ...state, phase: 'sing' } : state

export const check = (state: SingingState): SingingState => (state.phase === 'sing' ? { ...state, phase: 'checked' } : state)

/** Only for the first attempt; it can be changed until another begins. */
export function assess(state: SingingState, assessment: Assessment): SingingState {
  if (state.phase !== 'checked' || state.attempt > 0) return state
  const before = state.assessment ? state.results.slice(0, -1) : state.results
  return { ...state, assessment, results: [...before, { item: state.question.item, assessment }] }
}

/** The same question at once. Not before the first attempt is assessed, or it would be lost. */
export const retry = (state: SingingState): SingingState =>
  state.assessment && state.phase === 'checked'
    ? { ...state, phase: asked(state.config), turn: state.turn + 1, attempt: state.attempt + 1 }
    : state

export function nextSinging(state: SingingState, lastOf: LastOf, rng: Rng): SingingState {
  if (!state.assessment || state.phase !== 'checked') return state
  const { config, question } = state
  const item = pickItem(config.items, lastOf, question.item, rng)
  return {
    ...state,
    question: singingQuestion(item, config.range, config.tonic, rng, question),
    phase: asked(config),
    turn: state.turn + 1,
    attempt: 0,
    assessment: null,
  }
}

/** Items whose latest self-assessment in this series is "again". */
export function toWorkOn({ results }: SingingState): readonly SingingItem[] {
  const latest = new Map(results.map((result) => [itemKey(result.item), result]))
  return [...latest.values()].filter(({ assessment }) => assessment === 'again').map(({ item }) => item)
}
