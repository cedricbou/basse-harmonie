// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, test, vi } from 'vitest'
import { n } from '../core/testUtils'
import { createBassSynth, midiToFrequency } from '.'

test.each([
  [69, 440],
  [57, 220],
  [60, 261.6256],
  [23, 30.8677],
  [55, 195.9977],
])('midi %i = %f Hz', (midi, frequency) => {
  expect(midiToFrequency(midi)).toBeCloseTo(frequency, 3)
})

/** Records what the synth schedules. */
function fakeContext(state = 'suspended') {
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  })
  const node = () => ({
    gain: param(),
    frequency: param(),
    Q: param(),
    connect: vi.fn((target: unknown) => target),
    start: vi.fn(),
    stop: vi.fn(),
    onended: null as (() => void) | null,
  })
  const oscillators: ReturnType<typeof node>[] = []
  const gains: ReturnType<typeof node>[] = []
  const context = {
    state,
    currentTime: 10,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createGain: vi.fn(() => {
      const gain = node()
      gains.push(gain)
      return gain
    }),
    createBiquadFilter: vi.fn(node),
    createWaveShaper: vi.fn(node),
    createOscillator: vi.fn(() => {
      const oscillator = node()
      oscillators.push(oscillator)
      return oscillator
    }),
  }
  return { context, oscillators, gains, asContext: context as unknown as AudioContext }
}

describe('createBassSynth', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  /** Settled value of a promise, or 'pending'. */
  const settled = (promise: Promise<boolean>) => Promise.race([promise, Promise.resolve('pending')])

  it('reports when a playback starts and ends', async () => {
    const { context, oscillators, asContext } = fakeContext('running')
    const { started, ended } = createBassSynth({ createContext: () => asContext }).playInterval(n('A1'), n('E2'))
    await vi.advanceTimersByTimeAsync(100)
    expect(await settled(started)).toBe('pending')
    context.currentTime += 0.1
    await vi.advanceTimersByTimeAsync(100)
    expect(await started).toBe(true)
    expect(await settled(ended)).toBe('pending')
    oscillators.at(-1)!.onended!()
    expect(await ended).toBe(true)
  })

  it('gives up when the audio clock does not run, and cuts the notes', async () => {
    const { oscillators, asContext } = fakeContext('suspended')
    const { started, ended } = createBassSynth({ createContext: () => asContext }).playInterval(n('A1'), n('E2'))
    await vi.advanceTimersByTimeAsync(2000)
    expect(await started).toBe(false)
    expect(await ended).toBe(false)
    for (const o of oscillators) expect(o.stop.mock.lastCall![0]).toBeLessThan(10.2)
  })

  it('reports a playback cut by another one or by stop', async () => {
    const { context, oscillators, asContext } = fakeContext('running')
    const synth = createBassSynth({ createContext: () => asContext })
    const first = synth.playInterval(n('A1'), n('E2'))
    const lastOfFirst = oscillators.at(-1)!
    context.currentTime += 0.1
    await vi.advanceTimersByTimeAsync(100)
    const second = synth.playInterval(n('A1'), n('E2'))
    expect([await first.started, await first.ended]).toEqual([true, false])
    // The cut oscillators still fire `ended`: it must not end the second one.
    lastOfFirst.onended!()
    expect(await settled(second.ended)).toBe('pending')
    synth.stop()
    expect([await second.started, await second.ended]).toEqual([false, false])
  })

  it('reports false without audio', async () => {
    const { started, ended } = createBassSynth({ createContext: () => null }).playInterval(n('A1'), n('E2'))
    expect([await started, await ended]).toEqual([false, false])
  })

  it('creates the context lazily, once, and resumes it', () => {
    const { context, asContext } = fakeContext()
    const createContext = vi.fn(() => asContext)
    const synth = createBassSynth({ createContext })
    synth.setVolume(0.5)
    synth.stop()
    expect(createContext).not.toHaveBeenCalled()
    synth.unlock()
    synth.playNote(n('E1'))
    expect(createContext).toHaveBeenCalledTimes(1)
    expect(context.resume).toHaveBeenCalled()
  })

  it('plays at sounding pitch', () => {
    const { oscillators, asContext } = fakeContext()
    createBassSynth({ createContext: () => asContext }).playNote(n('A1'))
    expect(oscillators.map((o) => o.frequency.value)).toEqual([55, 55])
  })

  it('lets the first note die before the second starts', () => {
    const { oscillators, gains, asContext } = fakeContext('running')
    createBassSynth({ createContext: () => asContext }).playInterval(n('A1'), n('E2'))
    const second = Math.min(...oscillators.filter((o) => o.frequency.value > 60).map((o) => o.start.mock.calls[0]![0]))
    // Envelopes are the only gains with an attack.
    const [envelope] = gains.filter(({ gain }) => gain.linearRampToValueAtTime.mock.calls.length > 0)
    const [target, from, timeConstant] = envelope!.gain.setTargetAtTime.mock.lastCall!
    expect(target).toBe(0)
    // Below -40 dB, on top of its natural decay.
    expect(Math.exp((from - second) / timeConstant)).toBeLessThan(0.01)
  })

  it('plays start, target, then both', () => {
    const { oscillators, asContext } = fakeContext('running')
    createBassSynth({ createContext: () => asContext }).playInterval(n('A1'), n('A2'))
    const starts = new Map<number, Set<number>>()
    for (const o of oscillators) {
      const at = o.start.mock.calls[0]![0] as number
      starts.set(at, (starts.get(at) ?? new Set()).add(o.frequency.value))
    }
    const order = [...starts].sort(([a], [b]) => a - b).map(([, pitches]) => [...pitches])
    expect(order).toEqual([[55], [110], [55, 110]])
  })

  it('cuts everything still scheduled when playing again or stopping', () => {
    const { oscillators, asContext } = fakeContext('running')
    const synth = createBassSynth({ createContext: () => asContext })
    synth.playInterval(n('A1'), n('E2'))
    const first = [...oscillators]
    synth.playNote(n('D2'))
    const second = oscillators.slice(first.length)
    for (const o of first) expect(o.stop.mock.lastCall![0]).toBeLessThan(10.2)
    for (const o of second) expect(o.stop.mock.lastCall![0]).toBeGreaterThan(11)
    synth.stop()
    for (const o of second) expect(o.stop.mock.lastCall![0]).toBeLessThan(10.2)
  })

  it.each([
    ['missing Web Audio', undefined],
    ['no context', () => null],
    [
      'a throwing context',
      () => {
        throw new Error('denied')
      },
    ],
    ['a broken context', () => ({}) as AudioContext],
  ])('stays silent with %s', (_, createContext) => {
    const synth = createBassSynth({ createContext })
    expect(() => {
      synth.unlock()
      synth.playNote(n('B0'))
      synth.playInterval(n('B0'), n('F#1'))
      synth.setVolume(Number.NaN)
      synth.stop()
    }).not.toThrow()
  })
})
