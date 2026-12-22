// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { BassSynth } from '../../audio'
import { getInterval } from '../../core/interval'
import { staffChoices } from '../../exercises'
import { AboutSection, InstallSection } from '../About'
import { DroneSettings } from '../DroneControls'
import { SHOW_RELATIVE_EAR } from '../features'
import { DirectionField, DisplayAndSoundFields, LevelField, LowNotesField, type SettingsFieldsProps } from '../settingsFields'

export function SettingsScreen({ synth, ...fields }: SettingsFieldsProps & { synth: BassSynth }) {
  return (
    <div className="mx-auto grid max-w-2xl gap-7">
      <h1 className="text-2xl font-bold">Réglages</h1>
      <div>
        <LevelField {...fields} />
        <p className="mt-2 text-sm text-muted" data-testid="level-intervals">
          Intervalles : {staffChoices(fields.settings.level).map((id) => getInterval(id).name).join(', ')}.
        </p>
      </div>
      <DirectionField {...fields} />
      <DisplayAndSoundFields {...fields} synth={synth} />
      <LowNotesField {...fields} />
      {SHOW_RELATIVE_EAR && <DroneSettings {...fields} synth={synth} />}
      <InstallSection />
      <AboutSection />
    </div>
  )
}
