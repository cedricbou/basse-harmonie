// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState } from 'react'
import type { BassSynth } from '../../../audio'
import { degreeNote, type DegreeId } from '../../../core/degree'
import type { Note } from '../../../core/note'
import { useMelody } from '../../useMelody'

/** What the notes being played are for. `question` never shows on screen. */
export type PathKind = 'installation' | 'question' | 'comparison' | 'resolution' | 'degree'

export interface Path {
  readonly kind: PathKind
  readonly degrees: readonly DegreeId[]
}

/** Slower than a melody: two degrees to tell apart. */
const COMPARISON_PACE = 0.9

/** Plays degrees, and tells which one is heard. */
export function useDegreePath(synth: BassSynth) {
  const { step, blocked, play: playNotes, stop } = useMelody(synth)
  const [path, setPath] = useState<Path | null>(null)

  /** True once played to the end. */
  function play(kind: PathKind, drone: Note, degrees: readonly DegreeId[]): Promise<boolean> {
    setPath({ kind, degrees })
    return playNotes(degrees.map((id) => degreeNote(drone, id)), kind === 'comparison' ? { pace: COMPARISON_PACE } : {})
  }

  return { path, step, blocked, play, stop, heard: path && step !== null ? path.degrees[step]! : null }
}

export type DegreePlayer = ReturnType<typeof useDegreePath>
