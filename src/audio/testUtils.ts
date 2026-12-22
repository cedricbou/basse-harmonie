// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { vi } from 'vitest'

/** Test helper only: records what the synth schedules. */
export function fakeContext(state = 'suspended') {
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    setValueCurveAtTime: vi.fn(),
  })
  const node = () => ({
    gain: param(),
    frequency: param(),
    Q: param(),
    detune: param(),
    setPeriodicWave: vi.fn(),
    disconnect: vi.fn(),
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
    outputLatency: 0,
    onstatechange: null as (() => void) | null,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createGain: vi.fn(() => {
      const gain = node()
      gains.push(gain)
      return gain
    }),
    createBiquadFilter: vi.fn(node),
    createWaveShaper: vi.fn(node),
    createPeriodicWave: vi.fn((_: Float32Array, sines: Float32Array) => ({ sines })),
    createOscillator: vi.fn(() => {
      const oscillator = node()
      oscillators.push(oscillator)
      return oscillator
    }),
  }
  return { context, oscillators, gains, asContext: context as unknown as AudioContext }
}
