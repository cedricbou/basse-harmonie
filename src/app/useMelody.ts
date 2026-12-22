// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef, useState } from 'react'
import type { BassSynth, MelodyOptions, MelodyStep } from '../audio'

/** Plays notes in turn and tells which one is heard, so as to light it. The drone goes on underneath. */
export function useMelody(synth: BassSynth) {
  /** Index of the step being heard. */
  const [step, setStep] = useState<number | null>(null)
  /** The browser or the device refused to play. */
  const [blocked, setBlocked] = useState(false)
  const latest = useRef(0)

  // Leaving stops the sound (`go` in App.tsx), not this: the next screen may already be playing.
  useEffect(() => () => void latest.current++, [])

  /** Call it from a user gesture. True once played to the end, false if blocked or cut. */
  async function play(steps: readonly MelodyStep[], options: Pick<MelodyOptions, 'pace' | 'hold'> = {}): Promise<boolean> {
    const id = ++latest.current
    const isLatest = () => latest.current === id
    setStep(null)
    setBlocked(false)
    const { started, ended } = synth.playMelody(steps, { ...options, onStep: (index) => isLatest() && setStep(index) })
    const sounds = await started
    if (!isLatest()) return false
    if (!sounds) {
      setBlocked(true)
      return false
    }
    const done = await ended
    if (isLatest()) setStep(null)
    return done
  }

  function stop() {
    latest.current++
    setStep(null)
    synth.stopNotes()
  }

  return { step, blocked, play, stop }
}
