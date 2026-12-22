// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { toWritten, type Accidental, type Note } from '../core/note'

export interface StaffNote {
  /** VexFlow key at WRITTEN pitch, e.g. "c/3". */
  readonly key: string
  /** VexFlow accidental code, null when no sign is needed. */
  readonly sign: string | null
}

const SIGNS: Record<Accidental, string> = { [-2]: 'bb', [-1]: 'b', 0: 'n', 1: '#', 2: '##' }

/**
 * Converts sounding notes to what the staff shows. This is the only place
 * where the staff applies `toWritten`. A natural gets its sign only when
 * another note of the staff alters the same letter.
 */
export function toStaffNotes(notes: readonly Note[]): StaffNote[] {
  return notes.map((note) => {
    const written = toWritten(note)
    const needsSign =
      note.accidental !== 0 || notes.some((n) => n.letter === note.letter && n.accidental !== 0)
    return {
      key: `${written.letter.toLowerCase()}/${written.octave}`,
      sign: needsSign ? SIGNS[note.accidental] : null,
    }
  })
}
