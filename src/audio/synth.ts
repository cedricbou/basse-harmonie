// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { toMidi, type Note } from '../core/note'
import { createDrone, type Drone } from './drone'
import { midiToFrequency } from './pitch'
import { clampVolume, volumeToGain } from './volume'

/** What really happened to a playback. Neither promise ever rejects. */
export interface Listening {
  /** True once it sounds; false if the browser kept the audio blocked, or if it was cut before. */
  readonly started: Promise<boolean>
  /** True once played to the end; false if it never started or was cut. */
  readonly ended: Promise<boolean>
}

/** One moment of a melody: a note, or several together. */
export type MelodyStep = Note | readonly Note[]

export interface NoteOptions {
  /**
   * Seconds the last note, or the last notes together, are held, as a voice or
   * a bow would: something to compare one's own voice with. Without it they
   * die away by themselves, as on a plucked string.
   */
  readonly hold?: number
}

export interface MelodyOptions extends NoteOptions {
  /** Called when each step is heard, never once the melody is cut. */
  readonly onStep?: (index: number) => void
  /** Seconds from one step to the next. The last one rings longer. */
  readonly pace?: number
}

/**
 * Notes are at SOUNDING pitch. Every method is safe to call anywhere: without
 * Web Audio, or if it fails, nothing happens.
 */
export interface BassSynth {
  /** Creates or resumes the audio context. Call it from a user gesture. */
  unlock(): void
  playNote(note: Note, options?: NoteOptions): Listening
  /** Start, then target, then both together. Playing cuts whatever was playing. */
  playInterval(start: Note, target: Note): Listening
  /** One step after the other. Playing cuts whatever was playing. */
  playMelody(steps: readonly MelodyStep[], options?: MelodyOptions): Listening
  /** Cuts the notes, not the drone. */
  stopNotes(): void
  /** Cuts everything, drone included. */
  stop(): void
  /** Volume of the notes, 0 to 1, clamped. */
  setVolume(volume: number): void
  /** Held under the notes, which never cut it. */
  readonly drone: Drone
}

export interface BassSynthOptions {
  /** Initial volume, 0 to 1. */
  readonly volume?: number
  readonly droneVolume?: number
  /** Returns null when audio is unavailable. Injectable for tests. */
  readonly createContext?: () => AudioContext | null
}

// Timings, in seconds.

/** Late enough for the first attack to be scheduled ahead of the audio clock, or it would click. */
const LOOKAHEAD = 0.06
const NOTE_LENGTH = 1.4
/** From one note of an interval to the next. */
const STEP = 0.9
/** Silence before the next note: overlapping, two low notes blur into one another. */
const GAP = 0.12
const CHORD_LENGTH = 1.8
/** From one step of a melody to the next, unless told otherwise. */
const PACE = 0.6
const ATTACK = 0.004
const RELEASE = 0.025
/** Time constant of the natural decay of a note. */
const DECAY = 0.7
/** Attack of a held note, as a share of the usual one: two low ones and the drone stay in the limiter's straight part. */
const HELD_ATTACK = 0.82
/** What it settles at, as a share of its attack. */
const HELD_LEVEL = 0.7
/** A held note stops more gently, as it is still loud. */
const HELD_RELEASE = 0.08
const CUT = 0.01
/** After this many time constants an exponential decay is inaudible. */
const TAIL = 8

/** Delays in ms to notice that the audio clock runs, or to give up. */
const START_POLL = 25
const START_TIMEOUT = 1500
/** Seconds. Some browsers report absurd latencies. */
const MAX_LATENCY = 0.5

/** Peak gains, chosen with `KNEE`: nothing the app plays goes over it. */
const NOTE_LEVEL = 0.48
/** Quieter, as two notes add up. */
const CHORD_LEVEL = 0.296
/** Hz. Above it notes get quieter, as the ear hears them louder. */
const FULL_LEVEL_BELOW = 110

/** Highest level the limiter's curve covers, in full-scale units. */
const LIMITER_RANGE = 4
/** Below it the limiter changes nothing: bending two notes together would add frequencies of its own. */
const KNEE = 0.7

/*
 * The "round" sound, chosen by ear by the owner: see docs/decisions.md. Changing
 * it changes how hard intervals are to recognise: see `CURRENT_SOUND` in
 * `stats/earLog.ts`. Filters follow the note, `track` times its frequency, to
 * keep the same colour all over the neck.
 */
const SAW = 0.5
/** Few harmonics: it thickens the fundamental, in phase with the saw. */
const TRIANGLE = 0.15
/** Broad bump around harmonics 2 to 4, by which the ear places a low note. */
const BODY = { base: 60, track: 2.2, q: 0.7, gain: 9 }
/** Takes a little of the lowest end away, in dB below `frequency`. */
const SHELF = { frequency: 130, gain: -1 }
/** The low-pass filter opens on the attack, then closes: as on a string, the highs die first. */
const OPEN = { base: 1200, track: 8 }
const CLOSED = { base: 150, track: 2.8 }
/** Time constant of that closing, in seconds. */
const CLOSING = 0.4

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

/** A safety net: exactly linear up to the knee, never above full scale. */
function limiterCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2049)
  for (let i = 0; i < curve.length; i++) {
    const x = ((i / (curve.length - 1)) * 2 - 1) * LIMITER_RANGE
    const a = Math.abs(x)
    curve[i] = Math.sign(x) * (a <= KNEE ? a : KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE)))
  }
  return curve
}

function buildGraph(context: AudioContext, volume: number): Graph {
  const input = context.createGain()
  input.gain.value = 1 / LIMITER_RANGE
  const limiter = context.createWaveShaper()
  limiter.curve = limiterCurve()
  limiter.oversample = '4x'
  const output = context.createGain()
  output.gain.value = volumeToGain(volume)
  input.connect(limiter).connect(output).connect(context.destination)
  return { context, input, volume: output }
}

/** Saw and triangle through the body bump, the shelf and the closing low-pass filter. */
function scheduleNote(
  { context }: Graph,
  { gate, oscillators }: Playback,
  midi: number,
  start: number,
  length: number,
  level: number,
  held = false,
): void {
  const frequency = midiToFrequency(midi)
  const end = start + length
  const peak = (held ? HELD_ATTACK : 1) * level * Math.min(1, FULL_LEVEL_BELOW / frequency) ** 0.5
  const release = held ? HELD_RELEASE : RELEASE
  const at = ({ base, track }: { base: number; track: number }) => base + track * frequency

  const envelope = context.createGain()
  envelope.gain.value = 0
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(peak, start + ATTACK)
  envelope.gain.setTargetAtTime(held ? peak * HELD_LEVEL : 0, start + ATTACK, DECAY)
  envelope.gain.setTargetAtTime(0, end, release)
  envelope.connect(gate)

  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 1
  filter.frequency.setValueAtTime(at(OPEN), start)
  filter.frequency.setTargetAtTime(at(CLOSED), start + ATTACK, CLOSING)
  filter.connect(envelope)

  const body = context.createBiquadFilter()
  body.type = 'peaking'
  body.frequency.value = at(BODY)
  body.Q.value = BODY.q
  body.gain.value = BODY.gain
  const shelf = context.createBiquadFilter()
  shelf.type = 'lowshelf'
  shelf.frequency.value = SHELF.frequency
  shelf.gain.value = SHELF.gain
  body.connect(shelf).connect(filter)

  const addOscillator = (type: OscillatorType, gain: number, destination: AudioNode) => {
    const oscillator = context.createOscillator()
    oscillator.type = type
    oscillator.frequency.value = frequency
    const mix = context.createGain()
    mix.gain.value = gain
    oscillator.connect(mix).connect(destination)
    oscillator.start(start)
    oscillator.stop(end + release * TAIL)
    oscillators.push(oscillator)
  }
  addOscillator('sawtooth', SAW, body)
  addOscillator('triangle', TRIANGLE, body)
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

  /** Calls `onStep` when the ear gets each step: wireless headphones are a good 0.1 s late. */
  const watchSteps = (context: AudioContext, playback: Playback, times: readonly number[], onStep: (index: number) => void) => {
    let next = 0
    const check = () => {
      if (playing !== playback) return
      const heard = context.currentTime - Math.min(context.outputLatency || 0, MAX_LATENCY)
      if (heard > times[next]!) onStep(next++)
      if (next < times.length) setTimeout(check, START_POLL)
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

  const drone = createDrone(() => ready()?.context ?? null, options.droneVolume)

  return {
    drone,
    unlock: () => safely(() => void ready()),
    playNote: (note, { hold } = {}) =>
      play((target, playback, start) =>
        scheduleNote(target, playback, toMidi(note), start, hold ?? NOTE_LENGTH, NOTE_LEVEL, hold !== undefined),
      ),
    playInterval: (from, to) =>
      play((target, playback, start) => {
        const [first, second] = [toMidi(from), toMidi(to)]
        scheduleNote(target, playback, first, start, STEP - GAP, NOTE_LEVEL)
        scheduleNote(target, playback, second, start + STEP, STEP - GAP, NOTE_LEVEL)
        scheduleNote(target, playback, first, start + 2 * STEP, CHORD_LENGTH, CHORD_LEVEL)
        scheduleNote(target, playback, second, start + 2 * STEP, CHORD_LENGTH, CHORD_LEVEL)
      }),
    playMelody: (steps, { onStep, pace = PACE, hold } = {}) =>
      play((target, playback, start) => {
        steps.forEach((step, i) => {
          const notes = 'letter' in step ? [step] : step
          const together = notes.length > 1
          const last = i === steps.length - 1
          const length = !last ? pace - GAP : (hold ?? (together ? CHORD_LENGTH : NOTE_LENGTH))
          const held = last && hold !== undefined
          for (const note of notes) {
            scheduleNote(target, playback, toMidi(note), start + i * pace, length, together ? CHORD_LEVEL : NOTE_LEVEL, held)
          }
        })
        if (onStep) watchSteps(target.context, playback, steps.map((_, i) => start + i * pace), onStep)
      }),
    stopNotes: () => safely(cut),
    stop: () => {
      safely(cut)
      drone.stop()
    },
    setVolume: (value) =>
      safely(() => {
        volume = clampVolume(value)
        graph?.volume.gain.setTargetAtTime(volumeToGain(volume), graph.context.currentTime, 0.02)
      }),
  }
}
