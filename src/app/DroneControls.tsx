// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { BassSynth } from '../audio'
import { Button } from '../components/Button'
import { droneNote, type Tonic } from '../core/degree'
import { toMidi } from '../core/note'
import type { Settings } from '../stats'
import { DroneRegisterField, DroneTimbreField, DroneVolumeField, VolumeField, type SettingsFieldsProps } from './settingsFields'
import { useDrone } from './useDrone'

/** Starts and stops the drone, for a screen that shows it on its own. */
export function DroneButton({ synth, tonic, settings, className }: {
  synth: BassSynth
  tonic: Tonic
  settings: Settings
  className?: string
}) {
  const { status, toggle } = useDrone(synth, toMidi(droneNote(tonic, settings.droneRegister)))
  const on = status === 'starting' || status === 'playing'
  return (
    <>
      <Button variant="secondary" className={className} onClick={toggle}>
        {on ? 'Arrêter le bourdon' : 'Lancer le bourdon'}
      </Button>
      <p role="status" className="col-span-full empty:hidden">
        {status === 'blocked' && 'Le bourdon n’a pas démarré. Touche encore le bouton.'}
      </p>
    </>
  )
}

/**
 * Play and register of the drone, and its balance with the notes. It keeps
 * playing when the tonic or the register changes. `button`: false when the
 * screen already starts the drone by its own means.
 */
export function DroneControls({ synth, tonic, button = true, ...fields }: SettingsFieldsProps & {
  synth: BassSynth
  tonic: Tonic
  button?: boolean
}) {
  const { settings, onChange } = fields
  return (
    <section aria-label="Bourdon" className="grid gap-4 rounded-xl bg-surface p-4">
      {button && <DroneButton synth={synth} tonic={tonic} settings={settings} />}
      <DroneRegisterField {...fields} />
      <DroneVolumeField {...fields} />
      {/* Silent notes would turn the whole exercise off. */}
      <VolumeField label="Volume des notes" value={settings.volume} min={0.05} onChange={(volume) => onChange({ volume })} />
    </section>
  )
}

const TEST_TONIC: Tonic = { letter: 'C', accidental: 0 }

/** The drone in the settings: what applies to every exercise, and a way to hear it. */
export function DroneSettings({ synth, ...fields }: SettingsFieldsProps & { synth: BassSynth }) {
  return (
    <section aria-labelledby="drone-settings" className="grid gap-4">
      <h2 id="drone-settings" className="text-xl font-bold">Bourdon</h2>
      <DroneTimbreField {...fields} />
      <DroneRegisterField {...fields} />
      <DroneVolumeField {...fields} />
      {fields.settings.sound ? (
        <DroneButton synth={synth} tonic={TEST_TONIC} settings={fields.settings} />
      ) : (
        <p className="text-sm text-muted">Active le son pour écouter le bourdon.</p>
      )}
    </section>
  )
}
