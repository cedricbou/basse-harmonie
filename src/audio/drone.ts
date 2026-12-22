// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { DEFAULT_DRONE_TIMBRE, type DroneTimbreId } from '../core/degree'
import { midiToFrequency } from './pitch'
import { clampVolume, volumeToGain } from './volume'

/**
 * What the drone really does. `blocked`: asked for, but the browser kept the
 * audio silent. It goes back to `off` whenever something stops it: `stop`,
 * another screen, a hidden page, a phone call.
 */
export type DroneStatus = 'off' | 'starting' | 'playing' | 'blocked'

export interface DroneState {
  readonly status: DroneStatus
  /** Sounding pitch, null unless starting or playing. */
  readonly tonic: number | null
}

/** A held note under the others, with its own volume. No method ever throws. */
export interface Drone {
  /**
   * Starts it, or moves it to another tonic with a crossfade; same tonic: does
   * nothing. The first time, call it from a user gesture. True once it sounds.
   */
  start(midi: number): Promise<boolean>
  stop(): void
  /** Sound of the next starts. While it plays, changes it right away with a crossfade. */
  setTimbre(timbre: DroneTimbreId): void
  /** 0 to 1, clamped. */
  setVolume(volume: number): void
  /** For `useSyncExternalStore`: the same object until something changes. */
  getState(): DroneState
  /** Returns how to unsubscribe. */
  subscribe(listener: () => void): () => void
}

interface DroneTimbre {
  /**
   * [harmonic, amplitude]. Only the tonic and its fifth in any octave: the 5th
   * harmonic would suggest a major third, the 7th a minor seventh.
   */
  readonly partials: readonly (readonly [1 | 2 | 3 | 4 | 6 | 8 | 12 | 16, number])[]
  /** Amplitude of the second oscillator: weak, as two equal ones would cancel out at each beat. */
  readonly second: number
  /** Amplitude of the oscillator one octave up, a plain sine. */
  readonly octave: number
  /** Low-pass filter, which follows the tonic: `base` + `track` times its frequency. */
  readonly filter: { readonly base: number; readonly track: number }
  /** Makes the three equally loud. */
  readonly level: number
}

const TIMBRES: Record<DroneTimbreId, DroneTimbre> = {
  cello: {
    partials: [[1, 1], [2, 0.6], [3, 0.45], [4, 0.3], [6, 0.18], [8, 0.12], [12, 0.06], [16, 0.03]],
    second: 0.25,
    octave: 0.06,
    filter: { base: 200, track: 2.4 },
    level: 0.046,
  },
  pad: {
    partials: [[1, 1], [2, 0.5], [3, 0.28], [4, 0.14], [6, 0.03]],
    second: 0.3,
    octave: 0.08,
    filter: { base: 200, track: 2 },
    level: 0.067,
  },
  organ: {
    partials: [[1, 1], [2, 0.5], [3, 0.08], [4, 0.25], [8, 0.08]],
    second: 0.12,
    octave: 0.1,
    filter: { base: 200, track: 2.4 },
    level: 0.071,
  },
}

/** Cents between the two oscillators: about 4 on each side of the tonic. */
const SPREAD = 8

// In seconds.
const LOOKAHEAD = 0.06
const FADE_IN = 0.8
const FADE_OUT = 0.3
const CROSSFADE = 0.5

/** Delays in ms to notice that the audio clock runs, or to give up. */
const START_POLL = 25
const START_TIMEOUT = 1500

/** Hz. Above it the drone gets quieter, as the ear hears it louder. */
const FULL_LEVEL_BELOW = 65

/** Half a cosine from 0 to 1: no corner, so no click. */
const RISE = Float32Array.from({ length: 65 }, (_, i) => (1 - Math.cos((Math.PI * i) / 64)) / 2)
const FALL = RISE.slice().reverse()

interface Voice {
  readonly oscillators: OscillatorNode[]
  readonly gate: GainNode
}

function startVoice(context: AudioContext, bus: AudioNode, midi: number, timbre: DroneTimbre, at: number, fade: number): Voice {
  const frequency = midiToFrequency(midi)
  // Two gains, as a drone may be stopped while it still fades in.
  const gate = context.createGain()
  const rise = context.createGain()
  rise.gain.value = 0
  rise.gain.setValueCurveAtTime(RISE, at, fade)
  rise.connect(gate).connect(bus)
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 0
  filter.frequency.value = timbre.filter.base + timbre.filter.track * frequency
  filter.connect(rise)

  const wave = (partials: DroneTimbre['partials']) => {
    const sines = new Float32Array(17)
    for (const [harmonic, amplitude] of partials) sines[harmonic] = amplitude
    return context.createPeriodicWave(new Float32Array(17), sines, { disableNormalization: true })
  }
  const loudness = timbre.level * Math.min(1, FULL_LEVEL_BELOW / frequency) ** 0.75
  const addOscillator = (ratio: number, cents: number, gain: number, shape: PeriodicWave) => {
    const oscillator = context.createOscillator()
    oscillator.setPeriodicWave(shape)
    oscillator.frequency.value = frequency * ratio
    oscillator.detune.value = cents
    const mix = context.createGain()
    mix.gain.value = gain * loudness
    oscillator.connect(mix).connect(filter)
    oscillator.start(at)
    return oscillator
  }
  const tone = wave(timbre.partials)
  // The strong one is the closest to the tonic: together they are heard right in tune.
  const flat = (-SPREAD * timbre.second) / (1 + timbre.second)
  return {
    gate,
    oscillators: [
      addOscillator(1, flat, 1, tone),
      addOscillator(1, flat + SPREAD, timbre.second, tone),
      addOscillator(2, 0, timbre.octave, wave([[1, 1]])),
    ],
  }
}

const OFF: DroneState = { status: 'off', tonic: null }

/** `ready` creates or resumes the audio context, null when there is none. */
export function createDrone(ready: () => AudioContext | null, initialVolume = 0.7): Drone {
  let volume = clampVolume(initialVolume)
  let output: { readonly context: AudioContext; readonly bus: GainNode } | null = null
  let voice: Voice | null = null
  let timbre = DEFAULT_DRONE_TIMBRE
  let started: Promise<boolean> = Promise.resolve(false)
  let settle: (sounds: boolean) => void = () => {}
  let state = OFF
  const listeners = new Set<() => void>()

  const change = (next: DroneState) => {
    if (next.status === state.status && next.tonic === state.tonic) return
    state = next
    for (const listener of [...listeners]) listener()
  }

  /** Silences the current voice, whatever happens next. */
  const release = (fade: number) => {
    const ending = voice
    voice = null
    settle(false)
    if (!ending || !output) return
    const { context } = output
    try {
      // The clock is stopped: a fade would only sound later, out of the blue.
      if (context.state !== 'running') ending.gate.disconnect()
      else ending.gate.gain.setValueCurveAtTime(FALL, context.currentTime, fade)
      for (const oscillator of ending.oscillators) oscillator.stop(context.currentTime + fade + LOOKAHEAD)
    } catch {
      // Audio is never worth crashing the exercise.
    }
  }

  const stop = (status: 'off' | 'blocked' = 'off') => {
    release(FADE_OUT)
    change(status === 'off' ? OFF : { status, tonic: null })
  }

  const open = (): typeof output => {
    const context = ready()
    if (!context) return null
    if (output) return output
    const bus = context.createGain()
    bus.gain.value = volumeToGain(volume)
    bus.connect(context.destination)
    // A call, for instance: it must neither pretend to sound nor come back by itself.
    context.onstatechange = () => {
      if (context.state !== 'running' && state.status === 'playing') stop()
    }
    return (output = { context, bus })
  }

  /** Only a running clock proves that it sounds: see `watchStart` in `synth.ts`. */
  const watchStart = (context: AudioContext, watched: Voice, midi: number, at: number) => {
    let waited = 0
    const check = () => {
      if (voice !== watched) return
      if (context.currentTime > at) {
        settle(true)
        return change({ status: 'playing', tonic: midi })
      }
      waited += START_POLL
      if (waited > START_TIMEOUT) return stop('blocked')
      setTimeout(check, START_POLL)
    }
    setTimeout(check, START_POLL)
  }

  /** A new voice, in place of the current one if any. */
  const play = (midi: number): Promise<boolean> => {
    try {
      const target = open()
      if (target) {
        const { context, bus } = target
        const moving = voice !== null
        release(CROSSFADE)
        started = new Promise((resolve) => (settle = resolve))
        const at = context.currentTime + LOOKAHEAD
        voice = startVoice(context, bus, midi, TIMBRES[timbre], at, moving ? CROSSFADE : FADE_IN)
        // Moving does not interrupt it.
        change({ status: state.status === 'playing' ? 'playing' : 'starting', tonic: midi })
        watchStart(context, voice, midi, at)
        return started
      }
    } catch {
      // Reported below.
    }
    stop('blocked')
    return Promise.resolve(false)
  }

  return {
    start: (midi) => (voice && state.tonic === midi ? started : play(midi)),
    stop: () => stop(),
    setTimbre(id) {
      if (id === timbre) return
      timbre = id
      if (voice && state.tonic !== null) void play(state.tonic)
    },
    setVolume(value) {
      volume = clampVolume(value)
      try {
        output?.bus.gain.setTargetAtTime(volumeToGain(volume), output.context.currentTime, 0.02)
      } catch {
        // Stay silent.
      }
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
