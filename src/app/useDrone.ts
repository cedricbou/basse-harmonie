// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useSyncExternalStore } from 'react'
import type { BassSynth, DroneStatus } from '../audio'

/** The drone as it really is, on the given tonic (sounding MIDI pitch). It follows a change of tonic while it plays. */
export function useDrone({ drone }: BassSynth, tonic: number): { status: DroneStatus; toggle: () => void } {
  const { status } = useSyncExternalStore(drone.subscribe, drone.getState)
  const on = status === 'starting' || status === 'playing'
  useEffect(() => {
    // Does nothing when it is already there. Leaving stops it (`go` in App.tsx), not this.
    if (on) void drone.start(tonic)
  }, [drone, on, tonic])
  return { status, toggle: () => (on ? drone.stop() : void drone.start(tonic)) }
}
