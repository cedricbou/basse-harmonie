// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { ACCIDENTALS, formatNote, LETTERS, type Accidental, type Letter, type Notation } from '../core/note'
import { Button } from './Button'
import { SegmentedControl } from './SegmentedControl'

export interface NoteChoice {
  /** null until the player picks a letter. */
  readonly letter: Letter | null
  readonly accidental: Accidental
}

export const EMPTY_CHOICE: NoteChoice = { letter: null, accidental: 0 }

export interface NotePickerProps {
  value: NoteChoice
  onChange: (value: NoteChoice) => void
  /** Only called once a letter is chosen. */
  onSubmit: (value: { letter: Letter; accidental: Accidental }) => void
  notation: Notation
  disabled?: boolean
  submitLabel?: string
}

const ACCIDENTAL_NAMES: Record<Accidental, string> = {
  [-2]: 'double bémol',
  [-1]: 'bémol',
  0: 'bécarre',
  1: 'dièse',
  2: 'double dièse',
}

/** The sign alone; 'C' is dropped from the anglo name. */
const symbolOf = (accidental: Accidental) =>
  accidental === 0 ? '♮' : formatNote({ letter: 'C', accidental, octave: 0 }).slice(1)

export function NotePicker({
  value,
  onChange,
  onSubmit,
  notation,
  disabled = false,
  submitLabel = 'Valider',
}: NotePickerProps) {
  const { letter, accidental } = value
  const nameOf = (l: Letter, a: Accidental) => formatNote({ letter: l, accidental: a, octave: 0 }, notation)
  const submit = () => {
    if (letter && !disabled) onSubmit({ letter, accidental })
  }
  return (
    // Not a <form>: sandboxed frames block form submission, event included.
    <div
      className="grid gap-3"
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
        event.preventDefault()
        if (!event.repeat) submit()
      }}
    >
      <SegmentedControl
        label="Note"
        hideLabel
        options={LETTERS.map((l) => ({ value: l, label: nameOf(l, 0) }))}
        value={letter}
        onChange={(l) => onChange({ letter: l, accidental })}
        disabled={disabled}
      />
      <SegmentedControl
        label="Altération"
        hideLabel
        options={ACCIDENTALS.map((a) => ({
          value: a,
          label: <span className="text-xl leading-none">{symbolOf(a)}</span>,
          ariaLabel: ACCIDENTAL_NAMES[a],
        }))}
        value={accidental}
        onChange={(a) => onChange({ letter, accidental: a })}
        disabled={disabled}
      />
      <div className="flex items-center gap-4">
        <output className="min-w-24 flex-1 text-3xl font-bold" aria-label="Note choisie">
          {letter ? (
            nameOf(letter, accidental)
          ) : (
            <span className="text-base font-normal text-muted">Choisis une note</span>
          )}
        </output>
        <Button className="min-w-36" onClick={submit} disabled={disabled || !letter}>
          {submitLabel}
        </Button>
      </div>
    </div>
  )
}
