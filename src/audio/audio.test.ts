import { describe, expect, it, test, vi } from 'vitest'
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
  })
  const oscillators: ReturnType<typeof node>[] = []
  const context = {
    state,
    currentTime: 10,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createGain: vi.fn(node),
    createBiquadFilter: vi.fn(node),
    createWaveShaper: vi.fn(node),
    createOscillator: vi.fn(() => {
      const oscillator = node()
      oscillators.push(oscillator)
      return oscillator
    }),
  }
  return { context, oscillators, asContext: context as unknown as AudioContext }
}

describe('createBassSynth', () => {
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
    expect(oscillators.map((o) => o.frequency.value)).toEqual([55, 55, 55])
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
