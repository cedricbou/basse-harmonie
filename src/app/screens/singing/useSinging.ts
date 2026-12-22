// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef, useState } from 'react'
import type { BassSynth, MelodyStep } from '../../../audio'
import { degreeNote, droneNote, installationPhrase, TONICS } from '../../../core/degree'
import { toMidi, type Note } from '../../../core/note'
import {
  assess, check, createSinging, hearAgain, imagined, lastOf, nextSinging, recordAssessment, retry, tonicIn, toImagine,
  type Assessment, type SingingConfig, type SingingData, type SingingState,
} from '../../../singing'
import type { Settings } from '../../../stats'
import { useDrone } from '../../useDrone'
import { useMelody } from '../../useMelody'

/** Silence to hear the note inside, in ms. */
const IMAGINE = 2000
/** What appears after a tap may sit right under the finger (ms). Same as in App.tsx. */
const DOUBLE_TAP = 300
/** Seconds from one note to the next. */
const PHRASE_PACE = 0.55
const COMPARE_PACE = 0.9
/** Seconds the target is held, to compare it with a voice holding its own note. */
const HOLD = 3

export interface UseSingingOptions {
  data: SingingData
  onUpdate: (change: (data: SingingData) => SingingData) => void
  settings: Settings
  synth: BassSynth
}

/** One series of questions, with its sound. Side effects belong to the handlers returned. */
export function useSinging({ data, onUpdate, settings, synth }: UseSingingOptions) {
  const [state, setState] = useState<SingingState | null>(null)
  /** Readable at once, for what comes back after a sound. */
  const latest = useRef(state)
  const set = (next: SingingState | null) => {
    latest.current = next
    setState(next)
  }
  const melody = useMelody(synth)
  const changedAt = useRef(0)
  /** The last turn whose target was really heard: before that there is nothing to assess. */
  const [heardTurn, setHeardTurn] = useState<number | null>(null)

  const { scale, tonic } = state?.config ?? data
  const drone = useDrone(synth, toMidi(droneNote(TONICS[scale][tonic]!, settings.droneRegister)))
  /** A degree means nothing without its drone, which a call or a hidden page stops. */
  const needsDrone = state?.config.mode === 'degrees' && (drone.status === 'off' || drone.status === 'blocked')

  if (state?.phase === 'checked' && melody.step !== null && heardTurn !== state.turn) setHeardTurn(state.turn)

  const { phase, turn } = state ?? {}
  useEffect(() => {
    if (phase !== 'imagine' || needsDrone) return
    const timer = setTimeout(() => {
      changedAt.current = performance.now()
      set(latest.current && imagined(latest.current, turn!))
    }, IMAGINE)
    return () => clearTimeout(timer)
  }, [phase, turn, needsDrone])

  /** Applies a change; null if it made no sense, or if it looks like a double tap. */
  function change(apply: (state: SingingState) => SingingState): SingingState | null {
    const now = performance.now()
    const before = latest.current
    if (!before || now - changedAt.current < DOUBLE_TAP) return null
    const next = apply(before)
    if (next === before) return null
    changedAt.current = now
    set(next)
    return next
  }

  /** Plays what comes before the silence, then moves on, unless something else happened meanwhile. */
  async function introduce(given: SingingState) {
    const { phase, question, config, turn } = given
    if (config.mode === 'degrees') {
      const midi = toMidi(droneNote(TONICS[config.scale][config.tonic]!, settings.droneRegister))
      if (!(await synth.drone.start(midi)) || latest.current !== given) return
    }
    if (phase === 'imagine') return
    let steps: readonly Note[] = [question.reference]
    if (phase === 'install') {
      const low = tonicIn(config.range, config.scale, config.tonic)
      steps = installationPhrase(config.scale).map((id) => degreeNote({ ...low, octave: low.octave - 1 }, id))
    }
    if ((await melody.play(steps, { pace: PHRASE_PACE })) && latest.current) set(toImagine(latest.current, turn))
  }

  function start(config: SingingConfig) {
    synth.unlock()
    if (config.mode === 'intervals') synth.stop()
    const first = createSinging(config, lastOf(data), Math.random)
    changedAt.current = performance.now()
    setHeardTurn(null)
    set(first)
    void introduce(first)
  }

  function follow(next: SingingState | null) {
    if (!next) return
    melody.stop()
    if (next.phase === 'reference') void introduce(next)
  }

  /** Ends on the target. */
  const compare = (...steps: MelodyStep[]) => void melody.play(steps, { pace: COMPARE_PACE, hold: HOLD })

  return {
    state,
    heard: state !== null && heardTurn === state.turn,
    blocked: melody.blocked,
    needsDrone,
    start,
    /** Back to the settings. */
    close: () => set(null),
    /** Starts the drone again, and the key with it if it was not settled. */
    relaunch: () => state && void introduce(state),
    skip: () =>
      change((now) => (now.phase === 'install' ? toImagine : imagined)(now, now.turn)) && melody.stop(),
    replayReference() {
      if (!state) return
      const next = hearAgain(state)
      set(next)
      if (next.phase === 'reference') void introduce(next)
      else void melody.play([next.question.reference])
    },
    check() {
      const next = change(check)
      if (!next) return
      compare(next.question.target)
      if (!data.hinted) onUpdate((saved) => ({ ...saved, hinted: true }))
    },
    playTarget: () => state && compare(state.question.target),
    playBoth: () => state && compare(state.question.reference, state.question.target),
    playTogether: () => state && compare([state.question.reference, state.question.target]),
    assess(given: Assessment) {
      const before = state?.assessment
      const next = change((now) => assess(now, given))
      if (next) onUpdate((saved) => recordAssessment(saved, next.question.item, given, before ?? undefined))
    },
    retry: () => follow(change(retry)),
    next: () => follow(change((now) => nextSinging(now, lastOf(data), Math.random))),
  }
}

export type Singing = ReturnType<typeof useSinging>
