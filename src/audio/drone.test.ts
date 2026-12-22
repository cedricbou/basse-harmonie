// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DRONE_TIMBRE_LABELS, type DroneTimbreId } from '../core/degree'
import { n } from '../core/testUtils'
import { createBassSynth } from '.'
import { fakeContext } from './testUtils'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function setUp(contextState = 'running') {
  const fake = fakeContext(contextState)
  const synth = createBassSynth({ createContext: () => fake.asContext })
  /** Oscillators still sounding a while from now. */
  const lasting = () => fake.oscillators.filter((o) => o.stop.mock.calls.length === 0)
  const pass = async (seconds: number) => {
    fake.context.currentTime += seconds
    await vi.advanceTimersByTimeAsync(seconds * 1000)
  }
  return { ...fake, synth, drone: synth.drone, lasting, pass }
}

describe('drone', () => {
  it('says that it plays only once it sounds', async () => {
    const { drone, pass } = setUp()
    const seen: string[] = []
    drone.subscribe(() => seen.push(drone.getState().status))
    expect(drone.getState()).toEqual({ status: 'off', tonic: null })
    const started = drone.start(36)
    expect(drone.getState()).toEqual({ status: 'starting', tonic: 36 })
    await pass(0.2)
    expect(await started).toBe(true)
    expect(drone.getState()).toEqual({ status: 'playing', tonic: 36 })
    expect(drone.getState()).toBe(drone.getState())
    drone.stop()
    drone.stop()
    expect(seen).toEqual(['starting', 'playing', 'off'])
  })

  it('holds the tonic in tune, and fades in', () => {
    const { drone, oscillators, gains } = setUp()
    void drone.start(45)
    expect(oscillators.map((o) => Math.round(o.frequency.value))).toEqual([110, 110, 220])
    const [strong, weak] = oscillators.map((o) => o.detune.value) as [number, number]
    expect(weak - strong).toBeCloseTo(8)
    expect(Math.abs(strong)).toBeLessThan(2.5)
    const rises = gains.flatMap(({ gain }) => gain.setValueCurveAtTime.mock.calls)
    expect(rises).toHaveLength(1)
    const [curve, , length] = rises[0] as [Float32Array, number, number]
    expect([curve[0], curve.at(-1)]).toEqual([0, 1])
    expect(length).toBeGreaterThanOrEqual(0.5)
  })

  it.each(Object.keys(DRONE_TIMBRE_LABELS) as DroneTimbreId[])('%s has nothing but the tonic and its fifth', (timbre) => {
    const { drone, context } = setUp()
    drone.setTimbre(timbre)
    void drone.start(36)
    for (const [, sines] of context.createPeriodicWave.mock.calls) {
      sines.forEach((amplitude, harmonic) => {
        if (amplitude !== 0) expect([1, 2, 3, 4, 6, 8, 12, 16]).toContain(harmonic)
      })
    }
  })

  it('is not cut by the notes, nor when they are', async () => {
    const { synth, drone, lasting, pass } = setUp()
    void drone.start(36)
    await pass(0.2)
    synth.playNote(n('E3'))
    synth.playMelody([n('E3'), n('D3'), n('C3')])
    synth.stopNotes()
    expect(drone.getState().status).toBe('playing')
    expect(lasting()).toHaveLength(3)
  })

  it('stops with everything else, in a short fade', async () => {
    const { context, synth, drone, oscillators, lasting, pass } = setUp()
    void drone.start(36)
    await pass(1)
    synth.stop()
    expect(drone.getState()).toEqual({ status: 'off', tonic: null })
    expect(lasting()).toHaveLength(0)
    for (const o of oscillators) expect(o.stop.mock.lastCall![0]).toBeCloseTo(context.currentTime + 0.36)
  })

  it('moves to another tonic without a pause, and ignores the same one', async () => {
    const { drone, oscillators, lasting, pass } = setUp()
    void drone.start(36)
    await pass(1)
    const seen: string[] = []
    drone.subscribe(() => seen.push(drone.getState().status))
    expect(await drone.start(36)).toBe(true)
    expect(oscillators).toHaveLength(3)
    const moved = drone.start(43)
    expect(drone.getState()).toEqual({ status: 'playing', tonic: 43 })
    expect(lasting()).toEqual(oscillators.slice(3))
    await pass(0.2)
    expect(await moved).toBe(true)
    expect(seen).toEqual(['playing'])
  })

  it('changes its sound without a pause, and keeps it', async () => {
    const { context, drone, oscillators, lasting, pass } = setUp()
    /** Harmonics of the latest voice. */
    const sound = () => context.createPeriodicWave.mock.calls.at(-2)![1]
    drone.setTimbre('pad')
    expect(oscillators).toHaveLength(0)
    void drone.start(36)
    await pass(1)
    const pad = sound()
    const seen: string[] = []
    drone.subscribe(() => seen.push(drone.getState().status))
    drone.setTimbre('pad')
    expect(oscillators).toHaveLength(3)
    drone.setTimbre('organ')
    expect(drone.getState()).toEqual({ status: 'playing', tonic: 36 })
    expect(lasting()).toEqual(oscillators.slice(3))
    expect(oscillators[3]!.frequency.value).toBe(oscillators[0]!.frequency.value)
    const organ = sound()
    expect(organ).not.toEqual(pad)
    await pass(1)
    expect(seen).toEqual([])
    void drone.start(43)
    expect(sound()).toEqual(organ)
  })

  it('starts again after a stop', async () => {
    const { drone, lasting, pass } = setUp()
    const first = drone.start(36)
    drone.stop()
    expect(await first).toBe(false)
    const second = drone.start(36)
    await pass(0.2)
    expect(await second).toBe(true)
    expect(lasting()).toHaveLength(3)
  })

  it('gives up when the audio stays blocked, and does not sound later', async () => {
    const { drone, gains, lasting } = setUp('suspended')
    const started = drone.start(36)
    await vi.advanceTimersByTimeAsync(2000)
    expect(await started).toBe(false)
    expect(drone.getState()).toEqual({ status: 'blocked', tonic: null })
    expect(lasting()).toHaveLength(0)
    expect(gains.some(({ disconnect }) => disconnect.mock.calls.length > 0)).toBe(true)
  })

  it('stops for good on an interruption, such as a call', async () => {
    const { context, drone, lasting, pass } = setUp()
    void drone.start(36)
    await pass(0.2)
    context.state = 'interrupted'
    context.onstatechange!()
    expect(drone.getState().status).toBe('off')
    expect(lasting()).toHaveLength(0)
  })

  it('is blocked without audio', async () => {
    const { drone } = createBassSynth({ createContext: () => null })
    expect(await drone.start(36)).toBe(false)
    expect(drone.getState().status).toBe('blocked')
  })

  it('keeps its own volume', () => {
    const { synth, drone, gains } = setUp()
    drone.setVolume(0.6)
    void drone.start(36)
    synth.setVolume(0.1)
    const [bus] = gains.filter(({ gain }) => gain.value === 0.36)
    expect(bus!.gain.setTargetAtTime).not.toHaveBeenCalled()
    drone.setVolume(1)
    expect(bus!.gain.setTargetAtTime.mock.lastCall![0]).toBe(1)
  })
})
