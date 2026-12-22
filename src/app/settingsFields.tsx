// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { BassSynth } from '../audio'
import { Button } from '../components/Button'
import { SegmentedControl } from '../components/SegmentedControl'
import { DRONE_REGISTER_LABELS, DRONE_TIMBRE_LABELS, type DroneRegister, type DroneTimbreId } from '../core/degree'
import { DIRECTION_LABELS, LEVEL_LABELS, type DirectionSetting, type LevelId } from '../core/levels'
import { parseNote, type Notation } from '../core/note'
import type { Settings } from '../stats'

export interface SettingsFieldsProps {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
}

const options = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }))

export function LevelField({ settings, onChange }: SettingsFieldsProps) {
  return (
    <SegmentedControl<LevelId>
      label="Niveau"
      options={options(LEVEL_LABELS)}
      value={settings.level}
      onChange={(level) => onChange({ level })}
    />
  )
}

export function DirectionField({ settings, onChange }: SettingsFieldsProps) {
  return (
    <SegmentedControl<DirectionSetting>
      label="Sens"
      options={options(DIRECTION_LABELS)}
      value={settings.direction}
      onChange={(direction) => onChange({ direction })}
    />
  )
}

export function LowNotesField({ settings, onChange }: SettingsFieldsProps) {
  return (
    <div>
      <SegmentedControl<'on' | 'off'>
        label="Notes graves à l’oreille"
        options={[{ value: 'on', label: 'Activées' }, { value: 'off', label: 'Coupées' }]}
        value={settings.lowNotes ? 'on' : 'off'}
        onChange={(value) => onChange({ lowNotes: value === 'on' })}
      />
      <p className="mt-2 text-sm text-muted">
        Jusqu’au Si grave. Un haut-parleur de téléphone les rend mal : préfère un casque ou un ampli, ou coupe-les.
      </p>
    </div>
  )
}

export function DroneTimbreField({ settings, onChange }: SettingsFieldsProps) {
  return (
    <SegmentedControl<DroneTimbreId>
      label="Son du bourdon"
      options={options(DRONE_TIMBRE_LABELS)}
      value={settings.droneTimbre}
      onChange={(droneTimbre) => onChange({ droneTimbre })}
    />
  )
}

export function DroneRegisterField({ settings, onChange }: SettingsFieldsProps) {
  return (
    <SegmentedControl<DroneRegister>
      label="Hauteur du bourdon"
      options={options(DRONE_REGISTER_LABELS)}
      value={settings.droneRegister}
      onChange={(droneRegister) => onChange({ droneRegister })}
    />
  )
}

export function DroneVolumeField({ settings, onChange }: SettingsFieldsProps) {
  return <VolumeField label="Volume du bourdon" value={settings.droneVolume} onChange={(droneVolume) => onChange({ droneVolume })} />
}

/** `min`: lowest value offered, 0 for silence. */
export function VolumeField({ label, value, min = 0, onChange }: {
  label: string
  value: number
  min?: number
  onChange: (value: number) => void
}) {
  const percent = Math.round(value * 100)
  return (
    <label className="grid gap-1.5 font-medium">
      <span className="flex justify-between">
        {label} <span className="tabular-nums text-muted">{percent} %</span>
      </span>
      <input
        type="range"
        min={min * 100}
        max={100}
        step={5}
        value={percent}
        aria-valuetext={`${percent} %`}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
        className="h-11 w-full accent-accent"
      />
    </label>
  )
}

const TEST_START = parseNote('C2')!
const TEST_TARGET = parseNote('G2')!

/** The settings that also apply to a session in progress. */
export function DisplayAndSoundFields({ settings, onChange, synth }: SettingsFieldsProps & { synth: BassSynth }) {
  return (
    <>
      <SegmentedControl<Notation>
        label="Nom des notes"
        options={[{ value: 'solfege', label: 'Do Ré Mi' }, { value: 'anglo', label: 'C D E' }]}
        value={settings.notation}
        onChange={(notation) => onChange({ notation })}
      />
      <SegmentedControl<'on' | 'off'>
        label="Son"
        options={[{ value: 'on', label: 'Activé' }, { value: 'off', label: 'Coupé' }]}
        value={settings.sound ? 'on' : 'off'}
        onChange={(value) => onChange({ sound: value === 'on' })}
      />
      {!settings.sound && (
        <p className="-mt-3 text-sm text-muted">
          Sans le son, la session du jour laisse de côté l’exercice à l’oreille.
        </p>
      )}
      {settings.sound && (
        <div className="grid gap-3">
          <VolumeField label="Volume" value={settings.volume} onChange={(volume) => onChange({ volume })} />
          <Button variant="secondary" onClick={() => synth.playInterval(TEST_START, TEST_TARGET)}>
            Tester le son
          </Button>
          <p className="text-sm text-muted">
            Tu n’entends rien ? Vérifie le volume et le mode silencieux de ton téléphone.
          </p>
        </div>
      )}
    </>
  )
}
