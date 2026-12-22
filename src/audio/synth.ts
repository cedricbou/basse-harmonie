// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { toMidi, type Note } from '../core/note'
import { midiToFrequency } from './pitch'

/** What really happened to a playback. Neither promise ever rejects. */
export interface Listening {
  /** True once it sounds; false if the browser kept the audio blocked, or if it was cut before. */
  readonly started: Promise<boolean>
  /** True once played to the end; false if it never started or was cut. */
  readonly ended: Promise<boolean>
}

/**
 * Notes are at SOUNDING pitch. Every method is safe to call anywhere: without
 * Web Audio, or if it fails, nothing happens.
 */
export interface BassSynth {
  /** Creates or resumes the audio context. Call it from a user gesture. */
  unlock(): void
  playNote(note: Note): void
  /** Start, then target, then both together. Playing cuts whatever was playing. */
  playInterval(start: Note, target: Note): Listening
  stop(): void
  /** 0 to 1, clamped. */
  setVolume(volume: number): void
}

export interface BassSynthOptions {
  /** Initial volume, 0 to 1. */
  readonly volume?: number
  /** Returns null when audio is unavailable. Injectable for tests. */
  readonly createContext?: () => AudioContext | null
}

/** Timings in seconds. */
const LOOKAHEAD = 0.02
const NOTE_LENGTH = 1.4
const STEP = 0.7
const CHORD_LENGTH = 1.8
const ATTACK = 0.006
const RELEASE = 0.04
const CUT = 0.01
/** After this many time constants an exponential decay is inaudible. */
const TAIL = 8

/** Delays in ms to notice that the audio clock runs, or to give up. */
const START_POLL = 25
const START_TIMEOUT = 1500

/** Highest level the limiter's curve covers, in full-scale units. */
const LIMITER_RANGE = 4

interface Graph {
  readonly context: AudioContext
  readonly input: AudioNode
  readonly volume: GainNode
}

/** One playback: its own gate lets it fade out whatever its notes are doing. */
interface Playback {
  readonly gate: GainNode
  readonly oscillators: OscillatorNode[]
  /** Settles `Listening`; false also stands for "cut". */
  readonly onStarted: (started: boolean) => void
  readonly onEnded: (ended: boolean) => void
}

function defaultContext(): AudioContext | null {
  return typeof AudioContext === 'undefined' ? null : new AudioContext()
}

function clampVolume(volume: number): number {
  return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0
}

/** Squared, closer to perceived loudness than a linear gain. */
function volumeToGain(volume: number): number {
  return volume * volume
}

/** Soft limiter: nearly linear at low level, never above full scale. */
function limiterCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2049)
  for (let i = 0; i < curve.length; i++) {
    curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * LIMITER_RANGE)
  }
  return curve
}

function buildGraph(context: AudioContext, volume: number): Graph {
  const input = context.createGain()
  input.gain.value = 1 / LIMITER_RANGE
  const limiter = context.createWaveShaper()
  limiter.curve = limiterCurve()
  limiter.oversample = '2x'
  const output = context.createGain()
  output.gain.value = volumeToGain(volume)
  input.connect(limiter).connect(output).connect(context.destination)
  return { context, input, volume: output }
}

/**
 * Saw and triangle through a closing low-pass filter, plus a clean sine on the
 * fundamental. Small speakers reproduce little below 200 Hz, so low notes are
 * heard through their harmonics: the filter never closes below 700 Hz and a
 * bump around 600 Hz brings those harmonics forward.
 */
function scheduleNote(
  { context }: Graph,
  { gate, oscillators }: Playback,
  midi: number,
  start: number,
  length: number,
  level: number,
): void {
  const frequency = midiToFrequency(midi)
  const end = start + length

  const envelope = context.createGain()
  envelope.gain.value = 0
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(level, start + ATTACK)
  envelope.gain.setTargetAtTime(0, start + ATTACK, 0.7)
  envelope.gain.setTargetAtTime(0, end, RELEASE)
  envelope.connect(gate)

  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 1
  filter.frequency.setValueAtTime(2400 + frequency * 4, start)
  filter.frequency.setTargetAtTime(700 + frequency * 2, start + ATTACK, 0.18)
  filter.connect(envelope)

  const presence = context.createBiquadFilter()
  presence.type = 'peaking'
  presence.frequency.value = 600
  presence.Q.value = 0.7
  presence.gain.value = 9
  presence.connect(filter)

  const addOscillator = (type: OscillatorType, gain: number, destination: AudioNode) => {
    const oscillator = context.createOscillator()
    oscillator.type = type
    oscillator.frequency.value = frequency
    const mix = context.createGain()
    mix.gain.value = gain
    oscillator.connect(mix).connect(destination)
    oscillator.start(start)
    oscillator.stop(end + RELEASE * TAIL)
    oscillators.push(oscillator)
  }
  addOscillator('sawtooth', 0.45, presence)
  addOscillator('triangle', 0.25, presence)
  addOscillator('sine', 0.4, envelope)
}

export function createBassSynth(options: BassSynthOptions = {}): BassSynth {
  const { createContext = defaultContext } = options
  let volume = clampVolume(options.volume ?? 0.7)
  let graph: Graph | null = null
  let playing: Playback | null = null

  /** Audio is never worth crashing the exercise. */
  const safely = (action: () => void) => {
    try {
      action()
    } catch {
      // Stay silent.
    }
  }

  const ready = (): Graph | null => {
    if (!graph) {
      const context = createContext()
      if (!context) return null
      graph = buildGraph(context, volume)
    }
    // Also covers "interrupted", which iOS uses after a call.
    if (graph.context.state !== 'running') graph.context.resume().catch(() => {})
    return graph
  }

  const cut = () => {
    if (!graph || !playing) return
    const { gate, oscillators, onStarted, onEnded } = playing
    playing = null
    onStarted(false)
    onEnded(false)
    const now = graph.context.currentTime
    gate.gain.setTargetAtTime(0, now, CUT)
    for (const oscillator of oscillators) oscillator.stop(now + CUT * TAIL)
  }

  /**
   * A blocked context may claim nothing, or resume much later: only its clock
   * going past the first note proves that it sounds.
   */
  const watchStart = (context: AudioContext, playback: Playback, start: number) => {
    let waited = 0
    const check = () => {
      if (playing !== playback) return
      if (context.currentTime > start) return playback.onStarted(true)
      waited += START_POLL
      // Cut, so that it does not sound out of the blue later.
      if (waited > START_TIMEOUT) return safely(cut)
      setTimeout(check, START_POLL)
    }
    setTimeout(check, START_POLL)
  }

  const play = (schedule: (graph: Graph, playback: Playback, start: number) => void): Listening => {
    let onStarted!: (started: boolean) => void
    let onEnded!: (ended: boolean) => void
    const started = new Promise<boolean>((resolve) => (onStarted = resolve))
    const ended = new Promise<boolean>((resolve) => (onEnded = resolve))
    let scheduled = false
    safely(() => {
      const target = ready()
      if (!target) return
      const { context, input } = target
      cut()
      const gate = context.createGain()
      gate.gain.value = 1
      gate.connect(input)
      const playback: Playback = { gate, oscillators: [], onStarted, onEnded }
      playing = playback
      const start = context.currentTime + LOOKAHEAD
      schedule(target, playback, start)
      // Notes are scheduled in order: the last oscillator is the last to stop.
      playback.oscillators.at(-1)!.onended = () => {
        if (playing !== playback) return
        playing = null
        onStarted(true)
        onEnded(true)
      }
      watchStart(context, playback, start)
      scheduled = true
    })
    if (!scheduled) {
      onStarted(false)
      onEnded(false)
    }
    return { started, ended }
  }

  return {
    unlock: () => safely(() => void ready()),
    playNote: (note) =>
      void play((target, playback, start) =>
        scheduleNote(target, playback, toMidi(note), start, NOTE_LENGTH, 0.8),
      ),
    playInterval: (from, to) =>
      play((target, playback, start) => {
        const [first, second] = [toMidi(from), toMidi(to)]
        scheduleNote(target, playback, first, start, STEP - RELEASE, 0.8)
        scheduleNote(target, playback, second, start + STEP, STEP - RELEASE, 0.8)
        // Quieter, so that both together stay clear of the limiter.
        scheduleNote(target, playback, first, start + 2 * STEP, CHORD_LENGTH, 0.5)
        scheduleNote(target, playback, second, start + 2 * STEP, CHORD_LENGTH, 0.5)
      }),
    stop: () => safely(cut),
    setVolume: (value) =>
      safely(() => {
        volume = clampVolume(value)
        graph?.volume.gain.setTargetAtTime(volumeToGain(volume), graph.context.currentTime, 0.02)
      }),
  }
}
