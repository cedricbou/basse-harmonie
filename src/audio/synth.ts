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
  /** Defaults to `balanced`. */
  readonly timbre?: Timbre
  /** Returns null when audio is unavailable. Injectable for tests. */
  readonly createContext?: () => AudioContext | null
}

/** `base` + `track` x the note's frequency, in Hz: `track` keeps the colour even across the neck. */
interface Tracked {
  readonly base: number
  readonly track: number
}

/** What changes from one sound to another; envelope, timings and limiter are shared. */
export interface Timbre {
  /** Oscillator gains. */
  readonly saw: number
  readonly triangle: number
  /** Broad bump that carries the harmonics the ear identifies the note by. */
  readonly body: Tracked & { readonly q: number; readonly gain: number }
  /** Low shelf at 130 Hz, in dB. */
  readonly shelf: number
  /** Low-pass cutoff at the attack, then where it closes to: the highs die first. */
  readonly open: Tracked
  readonly closed: Tracked
  /** Time constant of that closing, in seconds. */
  readonly closing: number
  readonly level: number
}

export const TIMBRES = {
  /** Intermédiaire rond. */
  round: {
    saw: 0.5,
    triangle: 0.15,
    body: { base: 60, track: 2.2, q: 0.7, gain: 9 },
    shelf: -1,
    open: { base: 1200, track: 8 },
    closed: { base: 150, track: 2.8 },
    closing: 0.4,
    level: 0.8,
  },
  /** Intermédiaire équilibré. */
  balanced: {
    saw: 0.5,
    triangle: 0.1,
    body: { base: 90, track: 3, q: 0.7, gain: 9 },
    shelf: -1,
    open: { base: 1800, track: 10 },
    closed: { base: 320, track: 4.5 },
    closing: 0.4,
    level: 0.8,
  },
  /** Clear: judged too high by ear. */
  bright: {
    saw: 0.5,
    triangle: 0.1,
    body: { base: 700, track: 0, q: 0.7, gain: 7 },
    shelf: -7,
    open: { base: 4000, track: 6 },
    closed: { base: 1500, track: 4 },
    closing: 0.25,
    level: 1,
  },
} satisfies Record<string, Timbre>

/** Timings in seconds. */
const LOOKAHEAD = 0.06
const NOTE_LENGTH = 1.4
const STEP = 0.9
const GAP = 0.12
const CHORD_LENGTH = 1.8
const ATTACK = 0.004
const RELEASE = 0.025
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
  readonly timbre: Timbre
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
    const x = ((i / (curve.length - 1)) * 2 - 1) * LIMITER_RANGE
    const a = Math.abs(x)
    curve[i] = Math.sign(x) * (a <= 0.7 ? a : 0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3))
  }
  return curve
}

function buildGraph(context: AudioContext, volume: number, timbre: Timbre): Graph {
  const input = context.createGain()
  input.gain.value = 1 / LIMITER_RANGE
  const limiter = context.createWaveShaper()
  limiter.curve = limiterCurve()
  limiter.oversample = '4x'
  const output = context.createGain()
  output.gain.value = volumeToGain(volume)
  input.connect(limiter).connect(output).connect(context.destination)
  return { context, timbre, input, volume: output }
}

/**
 * Saw and triangle through a body bump and a closing low-pass filter. The ear places a low note by its harmonics 2 to 4.
 */
function scheduleNote(
  { context, timbre }: Graph,
  { gate, oscillators }: Playback,
  midi: number,
  start: number,
  length: number,
  level: number,
): void {
  const frequency = midiToFrequency(midi)
  const end = start + length
  const at = ({ base, track }: Tracked) => base + track * frequency

  const envelope = context.createGain()
  envelope.gain.value = 0
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(level * timbre.level * Math.min(1, 110 / frequency) ** 0.5, start + ATTACK)
  envelope.gain.setTargetAtTime(0, start + ATTACK, 0.7)
  envelope.gain.setTargetAtTime(0, end, RELEASE)
  envelope.connect(gate)

  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 1
  filter.frequency.setValueAtTime(at(timbre.open), start)
  filter.frequency.setTargetAtTime(at(timbre.closed), start + ATTACK, timbre.closing)
  filter.connect(envelope)

  const body = context.createBiquadFilter()
  body.type = 'peaking'
  body.frequency.value = at(timbre.body)
  body.Q.value = timbre.body.q
  body.gain.value = timbre.body.gain
  const shelf = context.createBiquadFilter()
  shelf.type = 'lowshelf'
  shelf.frequency.value = 130
  shelf.gain.value = timbre.shelf
  body.connect(shelf).connect(filter)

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
  addOscillator('sawtooth', timbre.saw, body)
  addOscillator('triangle', timbre.triangle, body)
}

export function createBassSynth(options: BassSynthOptions = {}): BassSynth {
  const { createContext = defaultContext, timbre = TIMBRES.balanced } = options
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
      graph = buildGraph(context, volume, timbre)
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
        scheduleNote(target, playback, toMidi(note), start, NOTE_LENGTH, 0.6),
      ),
    playInterval: (from, to) =>
      play((target, playback, start) => {
        const [first, second] = [toMidi(from), toMidi(to)]
        scheduleNote(target, playback, first, start, STEP - GAP, 0.6)
        scheduleNote(target, playback, second, start + STEP, STEP - GAP, 0.6)
        // Quieter, so that both together stay clear of the limiter.
        scheduleNote(target, playback, first, start + 2 * STEP, CHORD_LENGTH, 0.37)
        scheduleNote(target, playback, second, start + 2 * STEP, CHORD_LENGTH, 0.37)
      }),
    stop: () => safely(cut),
    setVolume: (value) =>
      safely(() => {
        volume = clampVolume(value)
        graph?.volume.gain.setTargetAtTime(volumeToGain(volume), graph.context.currentTime, 0.02)
      }),
  }
}
