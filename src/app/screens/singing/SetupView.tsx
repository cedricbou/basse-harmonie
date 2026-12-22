// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState } from 'react'
import type { BassSynth } from '../../../audio'
import { Button } from '../../../components/Button'
import { SegmentedControl } from '../../../components/SegmentedControl'
import { SCALE_MODE_LABELS, SCALE_MODES, TONICS, type ScaleMode } from '../../../core/degree'
import { DIRECTION_LABELS, LEVEL_LABELS, type DirectionSetting, type LevelId } from '../../../core/levels'
import { formatNote } from '../../../core/note'
import {
  chosenItems, hasSingingResults, itemsAt, SINGING_MODES, type SingingData, type SingingItem, type SingingMode,
} from '../../../singing'
import { DAILY_ADVICE, MODE_LABELS } from '../../../singing/wording'
import type { Settings } from '../../../stats'
import { DroneControls } from '../../DroneControls'
import { useMelody } from '../../useMelody'
import { RangeEditor, rangeLabel } from './RangeEditor'

const options = <T extends string>(ids: readonly T[], labels: Record<T, string>) =>
  ids.map((value) => ({ value, label: labels[value] }))
const LEVELS = options(Object.keys(LEVEL_LABELS) as LevelId[], LEVEL_LABELS)
const DIRECTIONS = options(Object.keys(DIRECTION_LABELS) as DirectionSetting[], DIRECTION_LABELS)

export interface SetupViewProps {
  data: SingingData
  onUpdate: (change: (data: SingingData) => SingingData) => void
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  synth: BassSynth
  onStart: (items: readonly SingingItem[]) => void
  onFeelings: () => void
}

export function SetupView({ data, onUpdate, settings, onChange, synth, onStart, onFeelings }: SetupViewProps) {
  const { mode, scale, tonic, range } = data
  const { notation } = settings
  const [editing, setEditing] = useState(range === null)
  const melody = useMelody(synth)
  const update = (patch: Partial<SingingData>) => onUpdate((latest) => ({ ...latest, ...patch }))
  const isDegrees = mode === 'degrees'
  const toWorkOn = itemsAt(data, 'again').filter((item) => (item.kind === 'degree' ? isDegrees && item.scale === scale : !isDegrees))

  const voice = editing ? (
    <RangeEditor
      range={range}
      notation={notation}
      onChange={(next) => update({ range: next })}
      onPlay={(...notes) => void melody.play(notes, 0.9)}
      onDone={() => {
        melody.stop()
        setEditing(false)
      }}
    />
  ) : (
    <section aria-label="Ta voix" className="flex items-center justify-between gap-3 rounded-xl bg-surface p-4">
      <p>
        <span className="block text-sm text-muted">Ta voix</span>
        <strong>{range && rangeLabel(range, notation)}</strong>
      </p>
      <Button variant="secondary" onClick={() => setEditing(true)}>Modifier</Button>
    </section>
  )

  return (
    <>
      {editing && voice}
      {melody.blocked && <p role="status">Le son n’a pas démarré. Touche encore le bouton.</p>}
      <SegmentedControl<SingingMode>
        label="Exercice"
        options={options(SINGING_MODES, MODE_LABELS)}
        value={mode}
        onChange={(next) => {
          // Nobody asked for a drone under the intervals.
          synth.stop()
          update({ mode: next })
        }}
      />
      {isDegrees ? (
        <>
          <SegmentedControl<LevelId> label="Niveau" options={LEVELS} value={data.degreeLevel} onChange={(degreeLevel) => update({ degreeLevel })} />
          <div className="grid grid-cols-[2fr_1fr] items-end gap-3">
            <SegmentedControl<ScaleMode>
              label="Mode"
              options={options(SCALE_MODES, SCALE_MODE_LABELS)}
              value={scale}
              onChange={(next) => update({ scale: next })}
            />
            <label className="grid gap-1.5 font-medium">
              Tonique
              <select
                value={tonic}
                onChange={(event) => update({ tonic: Number(event.target.value) })}
                className="min-h-12 w-full rounded-lg border border-line-strong bg-surface px-3 text-ink"
              >
                {TONICS[scale].map((each, i) => (
                  <option key={i} value={i}>{formatNote({ ...each, octave: 0 }, notation)}</option>
                ))}
              </select>
            </label>
          </div>
        </>
      ) : (
        <>
          <SegmentedControl<LevelId> label="Niveau" options={LEVELS} value={data.level} onChange={(level) => update({ level })} />
          <SegmentedControl<DirectionSetting> label="Sens" options={DIRECTIONS} value={data.direction} onChange={(direction) => update({ direction })} />
        </>
      )}
      {range && !editing && (
        <div className="grid gap-3">
          <Button onClick={() => onStart(chosenItems(data))}>Commencer</Button>
          {toWorkOn.length > 0 && (
            <Button variant="secondary" onClick={() => onStart(toWorkOn)}>Seulement «&nbsp;À retravailler&nbsp;» ({toWorkOn.length})</Button>
          )}
          <p className="text-sm text-muted">{DAILY_ADVICE}</p>
        </div>
      )}
      {isDegrees && <DroneControls synth={synth} tonic={TONICS[scale][tonic]!} settings={settings} onChange={onChange} />}
      {!editing && voice}
      {hasSingingResults(data) && <Button variant="secondary" onClick={onFeelings}>Où j’en suis</Button>}
    </>
  )
}
