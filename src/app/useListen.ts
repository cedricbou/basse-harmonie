// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef, useState } from 'react'
import type { BassSynth } from '../audio'
import type { Note } from '../core/note'

export type HeardInterval = readonly [start: Note, target: Note]

/** Plays intervals one after the other, outside of a session. */
export function useListen(synth: BassSynth) {
  /** The browser or the device refused to play. */
  const [blocked, setBlocked] = useState(false)
  const latest = useRef(0)

  // Leaving stops the sound (`go` in App.tsx), not this: the next screen may already be playing.
  useEffect(() => () => void latest.current++, [])

  /** Call it from a user gesture. */
  async function play(...intervals: readonly HeardInterval[]) {
    const id = ++latest.current
    setBlocked(false)
    for (const [start, target] of intervals) {
      const { started, ended } = synth.playInterval(start, target)
      const sounds = await started
      if (latest.current !== id) return
      if (!sounds) return setBlocked(true)
      // False when cut, by leaving the page for instance: the rest must not follow.
      if (!(await ended) || latest.current !== id) return
    }
  }

  return { blocked, play }
}
