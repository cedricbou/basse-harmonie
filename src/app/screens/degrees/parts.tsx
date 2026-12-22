// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { ArrowIcon } from '../../../components/icons'
import { SegmentedControl } from '../../../components/SegmentedControl'
import { getDegree, type DegreeId } from '../../../core/degree'
import type { Notation } from '../../../core/note'
import { passedTonics, resultsOf, type DegreesData } from '../../../degrees'
import { LEVEL_HINTS, spokenPath } from '../../../degrees/wording'
import { LevelChoice, ScaleChoice, TonicChoice } from '../../relativeEarFields'

export type Update = (change: (data: DegreesData) => DegreesData) => void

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

export function LevelAndMode({ data, onUpdate }: { data: DegreesData; onUpdate: Update }) {
  return (
    <>
      <LevelChoice
        level={data.level}
        hint={LEVEL_HINTS[data.mode][data.level]}
        onChange={(level) => onUpdate((latest) => ({ ...latest, level }))}
      />
      <ScaleChoice mode={data.mode} onChange={(mode) => onUpdate((latest) => ({ ...latest, mode }))} />
    </>
  )
}

export function KeyFields({ data, onUpdate, notation }: { data: DegreesData; onUpdate: Update; notation: Notation }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <LevelAndMode data={data} onUpdate={onUpdate} />
      <TonicChoice
        mode={data.mode}
        tonic={data.tonic}
        notation={notation}
        passed={passedTonics(resultsOf(data, data))}
        onChange={(tonic) => onUpdate((latest) => ({ ...latest, tonic }))}
      />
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
