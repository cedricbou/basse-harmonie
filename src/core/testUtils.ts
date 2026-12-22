// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { ACCIDENTALS, LETTERS, parseNote, type Note } from './note'

/** Test helpers only. */
export function n(text: string): Note {
  const note = parseNote(text)
  if (!note) throw new Error(`Invalid note: ${text}`)
  return note
}

/** All 35 spellings over the given octaves. */
export function allSpellings(octaves: readonly number[]): Note[] {
  return octaves.flatMap((octave) =>
    LETTERS.flatMap((letter) =>
      ACCIDENTALS.map((accidental): Note => ({ letter, accidental, octave })),
    ),
  )
}
