// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, test, vi } from 'vitest'
import { n } from '../core/testUtils'
import { createBassSynth, midiToFrequency } from '.'
import { fakeContext } from './testUtils'

test.each([
  [69, 440],
  [57, 220],
  [60, 261.6256],
  [23, 30.8677],
  [55, 195.9977],
])('midi %i = %f Hz', (midi, frequency) => {
  expect(midiToFrequency(midi)).toBeCloseTo(frequency, 3)
})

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

  describe('melody', () => {
    /** [start time, frequencies] of each step, in order. */
    const steps = (oscillators: ReturnType<typeof fakeContext>['oscillators']) => {
      const starts = new Map<number, Set<number>>()
      for (const o of oscillators) {
        const at = o.start.mock.calls[0]![0] as number
        starts.set(at, (starts.get(at) ?? new Set()).add(Math.round(o.frequency.value)))
      }
      return [...starts].map(([at, pitches]) => [at, [...pitches]] as const)
    }

    it('plays the steps in turn, notes together if asked, at the given pace', () => {
      const { oscillators, asContext } = fakeContext('running')
      createBassSynth({ createContext: () => asContext }).playMelody([n('A3'), n('B5'), [n('A3'), n('A4')]], { pace: 0.5 })
      const played = steps(oscillators)
      expect(played.map(([, pitches]) => pitches)).toEqual([[220], [988], [220, 440]])
      expect(played[1]![0] - played[0]![0]).toBeCloseTo(0.5)
      expect(played[2]![0] - played[1]![0]).toBeCloseTo(0.5)
    })

    it('tells each step when it is heard, with the delay of the headphones', async () => {
      const { context, oscillators, asContext } = fakeContext('running')
      context.outputLatency = 0.2
      const onStep = vi.fn()
      const { started, ended } = createBassSynth({ createContext: () => asContext }).playMelody([n('D3'), n('C3')], { onStep })
      const [first, second] = steps(oscillators).map(([at]) => at) as [number, number]
      const goTo = async (time: number) => {
        context.currentTime = time
        await vi.advanceTimersByTimeAsync(50)
        return onStep.mock.calls.flat()
      }
      expect(await goTo(first + 0.1)).toEqual([])
      expect(await started).toBe(true)
      expect(await goTo(first + 0.21)).toEqual([0])
      expect(await goTo(second + 0.1)).toEqual([0])
      expect(await goTo(second + 0.21)).toEqual([0, 1])
      oscillators.at(-1)!.onended!()
      expect(await ended).toBe(true)
    })

    it('says nothing more once cut', async () => {
      const { context, asContext } = fakeContext('running')
      const synth = createBassSynth({ createContext: () => asContext })
      const onStep = vi.fn()
      const { ended } = synth.playMelody([n('D3'), n('C3')], { onStep })
      synth.stopNotes()
      context.currentTime += 5
      await vi.advanceTimersByTimeAsync(500)
      expect(onStep).not.toHaveBeenCalled()
      expect(await ended).toBe(false)
    })

    it('holds only the last step, and only if asked', () => {
      const envelopes = (hold?: number) => {
        const { oscillators, gains, asContext } = fakeContext('running')
        createBassSynth({ createContext: () => asContext }).playMelody([n('A3'), [n('A3'), n('E4')]], { pace: 0.5, hold })
        const start = Math.max(...oscillators.map((o) => o.start.mock.calls[0]![0]))
        return gains.filter(({ gain }) => gain.linearRampToValueAtTime.mock.calls.length > 0).map(({ gain }) => ({
          settles: gain.setTargetAtTime.mock.calls[0]![0] / gain.linearRampToValueAtTime.mock.calls[0]![0],
          stops: gain.setTargetAtTime.mock.lastCall![1] - start,
        }))
      }
      expect(envelopes().map(({ settles }) => settles)).toEqual([0, 0, 0])
      const [before, ...last] = envelopes(3)
      expect(before!.settles).toBe(0)
      expect(before!.stops).toBeLessThan(0)
      for (const { settles, stops } of last) {
        expect(settles).toBeGreaterThan(0.5)
        expect(settles).toBeLessThan(1)
        expect(stops).toBeCloseTo(3)
      }
    })

    it('does nothing without notes', async () => {
      const { asContext } = fakeContext('running')
      const { started, ended } = createBassSynth({ createContext: () => asContext }).playMelody([])
      expect([await started, await ended]).toEqual([false, false])
    })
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
      synth.playMelody([n('C4')])
      void synth.drone.start(36)
      synth.drone.setVolume(Number.NaN)
      synth.setVolume(Number.NaN)
      synth.stop()
    }).not.toThrow()
  })
})
