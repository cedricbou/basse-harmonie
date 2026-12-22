// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef, useState } from 'react'
import type { BassSynth } from '../../../audio'
import { degreeNote, droneNote, installationPhrase, resolution, TONICS, type DegreeId, type DroneRegister } from '../../../core/degree'
import { toMidi, type Note } from '../../../core/note'
import {
  answerQuestion, createSeries, isAnswered, isFinished, isRight, nearestTo, nextQuestion, PASS_SCORE,
  recordAnswer, recordSeries, scoreOf, type DegreesData, type Series, type SeriesConfig,
} from '../../../degrees'
import { createRng, randomSeed } from '../../../session/random'
import type { DegreePlayer } from './useDegreePath'

/** What appears after a tap may sit under the finger: a second tap this close (ms) is a double tap. */
const DOUBLE_TAP = 300

export interface Run {
  readonly series: Series
  /** The phrase that settles the key, before the first question. */
  readonly installing: boolean
  /** The question can only be answered once heard. */
  readonly heard: boolean
  /** The explanation is over, or was cut: time for the name of the note. */
  readonly explained: boolean
  /** Tells, once and for all, to try without the drone. */
  readonly tellInnerTonic: boolean
}

interface Options {
  synth: BassSynth
  player: DegreePlayer
  data: DegreesData
  onUpdate: (change: (data: DegreesData) => DegreesData) => void
  register: DroneRegister
}

/** A series from the installation of the key to its result. Sound and saving belong to these handlers. */
export function useSeries({ synth, player, data, onUpdate, register }: Options) {
  const [run, setRun] = useState<Run | null>(null)
  /** Readable at once, by a second tap or once a melody is over. */
  const latest = useRef(run)
  const changedAt = useRef(0)
  /** When the question was first heard. Null: not yet, or the page was hidden since. */
  const heardAt = useRef<number | null>(null)

  const change = (next: Run | null) => {
    latest.current = next
    setRun(next)
  }
  const patch = (next: Partial<Run>) => change({ ...latest.current!, ...next })
  const drone = ({ mode, tonic }: SeriesConfig): Note => droneNote(TONICS[mode][tonic]!, register)

  const { step } = player
  const waiting = run !== null && !run.installing && !run.heard
  useEffect(() => {
    if (!waiting || step === null) return
    heardAt.current = performance.now()
    patch({ heard: true })
  }, [waiting, step])

  useEffect(() => {
    // The time spent away would count as hesitation.
    const onVisibilityChange = () => document.visibilityState === 'hidden' && (heardAt.current = null)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  /** The phrase again, with its drone. The first question follows. */
  async function install() {
    const { series } = latest.current!
    const note = drone(series)
    void synth.drone.start(toMidi(note))
    if (await player.play('installation', note, installationPhrase(series.mode)) && latest.current?.installing) ask()
  }

  /** Plays the question on screen, for the first time. */
  function ask() {
    heardAt.current = null
    patch({ installing: false, heard: false, explained: false })
    replay()
  }

  function start(config: SeriesConfig) {
    synth.unlock()
    change({
      series: createSeries(config, createRng(randomSeed())),
      installing: true, heard: false, explained: false, tellInnerTonic: false,
    })
    changedAt.current = performance.now()
    window.scrollTo(0, 0)
    void install()
  }

  function replay() {
    const { series } = latest.current!
    void player.play('question', drone(series), [series.questions[series.index]!])
  }

  /** The answer given, then the right one. True once played to the end. */
  function compare() {
    const { series } = latest.current!
    const { asked, chosen } = series.answers[series.index]!
    return player.play('comparison', drone(series), [nearestTo(asked, chosen), asked])
  }

  function resolve() {
    const { series } = latest.current!
    return player.play('resolution', drone(series), resolution(series.mode, series.questions[series.index]!))
  }

  function answer(chosen: DegreeId) {
    const now = performance.now()
    const before = latest.current
    if (!before?.heard || now - changedAt.current < DOUBLE_TAP) return
    const series = answerQuestion(before.series, chosen, heardAt.current === null ? null : now - heardAt.current)
    if (series === before.series) return
    changedAt.current = now
    const given = series.answers[series.index]!
    // The series counts as soon as its last answer is given, even without looking at the result.
    const done = series.answers.length === series.questions.length
    const score = scoreOf(series)
    const tellInnerTonic = done && score >= PASS_SCORE && !data.toldInnerTonic
    patch({ series, tellInnerTonic })
    onUpdate((saved) => {
      const next = recordAnswer(saved, series, given)
      return done ? { ...recordSeries(next, series, score), toldInnerTonic: next.toldInnerTonic || tellInnerTonic } : next
    })
    void explain(series, isRight(given))
  }

  async function explain(series: Series, right: boolean) {
    const goOn = right || (await compare())
    if (goOn && data.autoResolve) await resolve()
    // Unless the player has gone on.
    if (latest.current?.series === series) patch({ explained: true })
  }

  function next() {
    const now = performance.now()
    const before = latest.current
    if (!before || !isAnswered(before.series) || now - changedAt.current < DOUBLE_TAP) return
    changedAt.current = now
    patch({ series: nextQuestion(before.series) })
    if (!isFinished(latest.current!.series)) return ask()
    synth.stop()
    window.scrollTo(0, 0)
  }

  function quit() {
    synth.stop()
    change(null)
    window.scrollTo(0, 0)
  }

  const asked = run?.series.answers[run.series.index]?.asked
  return {
    run, start, install, ask, replay, compare, resolve, answer, next, quit,
    /** The note of the degree played, once answered. */
    note: run && asked ? degreeNote(drone(run.series), asked) : null,
  }
}

export type SeriesControls = ReturnType<typeof useSeries>
