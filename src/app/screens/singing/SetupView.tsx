// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState } from 'react'
import type { BassSynth } from '../../../audio'
import { Button } from '../../../components/Button'
import { ArrowIcon } from '../../../components/icons'
import { SegmentedControl } from '../../../components/SegmentedControl'
import { TONICS } from '../../../core/degree'
import { DIRECTION_LABELS, type DirectionSetting } from '../../../core/levels'
import {
  chosenItems, hasSingingResults, itemsAt, SINGING_MODES, type SingingData, type SingingItem, type SingingMode,
} from '../../../singing'
import { DAILY_ADVICE, MODE_LABELS } from '../../../singing/wording'
import type { Settings } from '../../../stats'
import { DroneControls } from '../../DroneControls'
import { LevelChoice, ScaleChoice, TonicChoice } from '../../relativeEarFields'
import { useMelody } from '../../useMelody'
import { RangeEditor, rangeLabel } from './RangeEditor'

const options = <T extends string>(ids: readonly T[], labels: Record<T, string>) =>
  ids.map((value) => ({ value, label: labels[value] }))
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
      onPlay={(...notes) => void melody.play(notes, { pace: 0.9 })}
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
          <LevelChoice level={data.degreeLevel} onChange={(degreeLevel) => update({ degreeLevel })} />
          <ScaleChoice mode={scale} onChange={(next) => update({ scale: next })} />
          <TonicChoice mode={scale} tonic={tonic} notation={notation} onChange={(next) => update({ tonic: next })} />
        </>
      ) : (
        <>
          <LevelChoice level={data.level} onChange={(level) => update({ level })} />
          <SegmentedControl<DirectionSetting> label="Sens" options={DIRECTIONS} value={data.direction} onChange={(direction) => update({ direction })} />
        </>
      )}
      {range && !editing && (
        <div className="grid gap-3">
          <Button className="min-h-14 text-lg" onClick={() => onStart(chosenItems(data))}>
            Commencer
            <ArrowIcon />
          </Button>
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
