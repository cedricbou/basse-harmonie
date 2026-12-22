// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { Button } from '../components/Button'
import { SegmentedControl } from '../components/SegmentedControl'
import { SCALE_MODE_LABELS, SCALE_MODES, TONICS, type ScaleMode } from '../core/degree'
import { LEVEL_LABELS, type LevelId } from '../core/levels'
import { formatNote, type Notation } from '../core/note'

/** What the functional ear and the singing exercise have in common on screen, always in this order. */

export function SoundOff({ onTurnSoundOn }: { onTurnSoundOn: () => void }) {
  return (
    <div className="grid gap-3 rounded-lg bg-accent-soft p-4">
      <p>Le son est coupé. Cet exercice se fait à l’oreille : il lui faut le son.</p>
      <Button onClick={onTurnSoundOn}>Activer le son</Button>
    </div>
  )
}

/** `hint`: what the level contains. */
export function LevelChoice({ level, hint, onChange }: { level: LevelId; hint?: string; onChange: (level: LevelId) => void }) {
  return (
    <div>
      <SegmentedControl<LevelId>
        label="Niveau"
        options={(Object.keys(LEVEL_LABELS) as LevelId[]).map((value) => ({ value, label: LEVEL_LABELS[value] }))}
        value={level}
        onChange={onChange}
      />
      {hint && <p className="mt-1.5 text-sm text-muted">{hint}</p>}
    </div>
  )
}

export function ScaleChoice({ mode, onChange }: { mode: ScaleMode; onChange: (mode: ScaleMode) => void }) {
  return (
    <SegmentedControl<ScaleMode>
      label="Mode"
      options={SCALE_MODES.map((value) => ({ value, label: SCALE_MODE_LABELS[value] }))}
      value={mode}
      onChange={onChange}
    />
  )
}

/** `tonic`: index in `TONICS`. `passed` ones are marked. */
export function TonicChoice({ mode, tonic, notation, passed = [], onChange }: {
  mode: ScaleMode
  tonic: number
  notation: Notation
  passed?: readonly number[]
  onChange: (tonic: number) => void
}) {
  return (
    <label className="grid gap-1.5 font-medium">
      Tonalité
      <select
        value={tonic}
        onChange={(event) => onChange(Number(event.target.value))}
        className="min-h-12 w-full min-w-0 rounded-lg bg-surface px-3 text-base text-ink ring-1 ring-inset ring-line-strong"
      >
        {TONICS[mode].map((each, id) => (
          <option key={id} value={id}>
            {formatNote({ ...each, octave: 0 }, notation)}{passed.includes(id) ? ' (réussie)' : ''}
          </option>
        ))}
      </select>
    </label>
  )
}
