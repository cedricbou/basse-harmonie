// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { Note, Notation } from '../../../core/note'
import { formatNote } from '../../../core/note'
import { spellingsForMidi } from '../../../core/fretboard'
import { Button } from '../../../components/Button'
import { SegmentedControl } from '../../../components/SegmentedControl'
import { shiftLimit, VOICE_IDS, VOICES, type VocalRange, type VoiceId } from '../../../singing'
import { OTHER_OCTAVE } from '../../../singing/wording'

const noteAt = (midi: number): Note => spellingsForMidi(midi, 1)[0]!

export const rangeLabel = ({ low, high }: VocalRange, notation: Notation) =>
  [low, high].map((midi) => formatNote(noteAt(midi), notation, { withOctave: true })).join(' à ')

const LIMITS = [
  { limit: 'low', label: 'Note la plus grave' },
  { limit: 'high', label: 'Note la plus aiguë' },
] as const

export interface RangeEditorProps {
  range: VocalRange | null
  notation: Notation
  onChange: (range: VocalRange) => void
  onPlay: (...notes: Note[]) => void
  onDone: () => void
}

export function RangeEditor({ range, notation, onChange, onPlay, onDone }: RangeEditorProps) {
  const voice = VOICE_IDS.find((id) => VOICES[id].range.low === range?.low && VOICES[id].range.high === range.high)
  return (
    <section aria-label="Ta voix" className="grid gap-4 rounded-xl bg-surface p-4">
      <SegmentedControl<VoiceId>
        label="Choisis ta voix"
        options={VOICE_IDS.map((value) => ({ value, label: VOICES[value].label }))}
        value={voice ?? null}
        onChange={(id) => onChange(VOICES[id].range)}
      />
      {range && (
        <>
          {LIMITS.map(({ limit, label }) => {
            const [down, up] = ([-1, 1] as const).map((semitones) => shiftLimit(range, limit, semitones))
            const shift = (next: VocalRange) => {
              onChange(next)
              onPlay(noteAt(next[limit]))
            }
            const name = formatNote(noteAt(range[limit]), notation, { withOctave: true })
            return (
              <div key={limit} role="group" aria-label={label} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
                <p>
                  <span className="block text-sm text-muted">{label}</span>
                  <strong className="text-lg" aria-live="polite">{name}</strong>
                </p>
                <Button variant="secondary" className="px-0! w-12 text-xl" aria-label="Un demi-ton plus bas" disabled={!down} onClick={() => shift(down!)}>
                  −
                </Button>
                <Button variant="secondary" className="px-0! w-12 text-xl" aria-label="Un demi-ton plus haut" disabled={!up} onClick={() => shift(up!)}>
                  +
                </Button>
              </div>
            )
          })}
          <Button variant="secondary" onClick={() => onPlay(noteAt(range.low), noteAt(range.high))}>Écouter les deux limites</Button>
        </>
      )}
      <p className="text-sm text-muted">
        Tu dois pouvoir chanter les deux limites sans forcer. {OTHER_OCTAVE}
        {range && ' Il faut au moins une octave et un ton entre les deux.'}
      </p>
      {range && <Button onClick={onDone}>C’est bon</Button>}
    </section>
  )
}
