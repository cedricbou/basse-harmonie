// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { BassSynth } from '../audio'
import { Button } from '../components/Button'
import { SegmentedControl } from '../components/SegmentedControl'
import { DRONE_REGISTER_LABELS, droneNote, type DroneRegister, type Tonic } from '../core/degree'
import { toMidi } from '../core/note'
import { VolumeField, type SettingsFieldsProps } from './settingsFields'
import { useDrone } from './useDrone'

/** Play and register of the drone, and its balance with the notes. It keeps playing when the tonic or the register changes. */
export function DroneControls({ synth, tonic, settings, onChange }: SettingsFieldsProps & { synth: BassSynth; tonic: Tonic }) {
  const { status, toggle } = useDrone(synth, toMidi(droneNote(tonic, settings.droneRegister)))
  const on = status === 'starting' || status === 'playing'
  return (
    <section aria-label="Bourdon" className="grid gap-4 rounded-xl bg-surface p-4">
      <Button variant={on ? 'secondary' : 'primary'} onClick={toggle}>
        {on ? 'Arrêter le bourdon' : 'Lancer le bourdon'}
      </Button>
      <p role="status" className="empty:hidden">
        {status === 'blocked' && 'Le bourdon n’a pas démarré. Touche encore le bouton.'}
      </p>
      <SegmentedControl<DroneRegister>
        label="Hauteur du bourdon"
        options={(Object.keys(DRONE_REGISTER_LABELS) as DroneRegister[]).map((value) => ({ value, label: DRONE_REGISTER_LABELS[value] }))}
        value={settings.droneRegister}
        onChange={(droneRegister) => onChange({ droneRegister })}
      />
      <VolumeField label="Volume du bourdon" value={settings.droneVolume} onChange={(droneVolume) => onChange({ droneVolume })} />
      {/* Silent notes would turn the whole exercise off. */}
      <VolumeField label="Volume des notes" value={settings.volume} min={0.05} onChange={(volume) => onChange({ volume })} />
    </section>
  )
}
