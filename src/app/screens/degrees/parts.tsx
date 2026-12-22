// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { ReactNode } from 'react'
import type { BassSynth } from '../../../audio'
import { Button } from '../../../components/Button'
import { ArrowIcon } from '../../../components/icons'
import { SegmentedControl } from '../../../components/SegmentedControl'
import { getDegree, SCALE_MODE_LABELS, SCALE_MODES, type DegreeId, type ScaleMode } from '../../../core/degree'
import { LEVEL_LABELS, type LevelId } from '../../../core/levels'
import type { Notation } from '../../../core/note'
import { passedTonics, resultsOf, TONIC_IDS, type DegreesData, type TonicId } from '../../../degrees'
import { LEVEL_HINTS, spokenPath, tonicName } from '../../../degrees/wording'
import { useDrone } from '../../useDrone'

export type Update = (change: (data: DegreesData) => DegreesData) => void

export function Panel({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 rounded-lg bg-accent-soft p-4">{children}</div>
}

/** Longer than any resolution: no room for arrows on a phone. */
const MAX_ARROWS = 5

/** Degrees played in turn; the one being heard is lit. */
export function DegreePath({ label, degrees, step }: { label: string; degrees: readonly DegreeId[]; step: number | null }) {
  return (
    <div>
      <p className="sr-only">{label} : {spokenPath(degrees)}</p>
      <div aria-hidden="true" className="flex flex-wrap items-center gap-1" data-testid="path">
        {degrees.map((id, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && degrees.length <= MAX_ARROWS && <ArrowIcon className="size-3 text-muted" />}
            <span
              data-lit={i === step || undefined}
              className={`min-w-7 rounded-md px-1.5 py-0.5 text-center font-bold ring-1 ring-inset ${
                i === step ? 'bg-accent text-on-accent ring-accent' : 'bg-surface text-ink ring-line-strong'
              }`}
            >
              {getDegree(id).label}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

/** Short form of `DroneControls`, within reach of the degrees. */
export function DroneToggle({ synth, tonic }: { synth: BassSynth; tonic: number }) {
  const { status, toggle } = useDrone(synth, tonic)
  const on = status === 'starting' || status === 'playing'
  return (
    <Button variant="secondary" className="px-3!" onClick={toggle}>
      {on ? 'Couper le bourdon' : 'Jouer le bourdon'}
    </Button>
  )
}

export function ModeAndLevel({ data, onUpdate }: { data: DegreesData; onUpdate: Update }) {
  return (
    <>
      <SegmentedControl<ScaleMode>
        label="Mode"
        options={SCALE_MODES.map((value) => ({ value, label: SCALE_MODE_LABELS[value] }))}
        value={data.mode}
        onChange={(mode) => onUpdate((latest) => ({ ...latest, mode }))}
      />
      <div>
        <SegmentedControl<LevelId>
          label="Niveau"
          options={(Object.keys(LEVEL_LABELS) as LevelId[]).map((value) => ({ value, label: LEVEL_LABELS[value] }))}
          value={data.level}
          onChange={(level) => onUpdate((latest) => ({ ...latest, level }))}
        />
        <p className="mt-1.5 text-sm text-muted">{LEVEL_HINTS[data.mode][data.level]}</p>
      </div>
    </>
  )
}

export function KeyFields({ data, onUpdate, notation }: { data: DegreesData; onUpdate: Update; notation: Notation }) {
  const passed = passedTonics(resultsOf(data, data))
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <ModeAndLevel data={data} onUpdate={onUpdate} />
      <label className="grid gap-1.5 font-medium">
        Tonalité
        <select
          value={data.tonic}
          onChange={(event) => {
            const tonic: TonicId = Number(event.target.value)
            onUpdate((latest) => ({ ...latest, tonic }))
          }}
          className="min-h-12 w-full min-w-0 rounded-lg bg-surface px-3 text-base ring-1 ring-inset ring-line-strong"
        >
          {TONIC_IDS.map((id) => (
            <option key={id} value={id}>
              {tonicName(data.mode, id, notation)}{passed.includes(id) ? ' (réussie)' : ''}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

export function ResolveField({ data, onUpdate }: { data: DegreesData; onUpdate: Update }) {
  return (
    <SegmentedControl<'on' | 'off'>
      label="Résolution après chaque réponse"
      options={[{ value: 'on', label: 'Automatique' }, { value: 'off', label: 'À la demande' }]}
      value={data.autoResolve ? 'on' : 'off'}
      onChange={(value) => onUpdate((latest) => ({ ...latest, autoResolve: value === 'on' }))}
    />
  )
}
