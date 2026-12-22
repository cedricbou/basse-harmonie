// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { BassSynth } from '../../audio'
import { Button } from '../../components/Button'
import { degreeNote, droneNote, TONICS } from '../../core/degree'
import type { SingingData } from '../../singing'
import { DESCRIPTION, TITLE } from '../../singing/wording'
import type { Settings } from '../../stats'
import { DroneControls } from '../DroneControls'
import { useMelody } from '../useMelody'

export interface SingingScreenProps {
  data: SingingData
  /** Changes what is saved, from its latest value. Call it from an event handler. */
  onUpdate: (change: (data: SingingData) => SingingData) => void
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  synth: BassSynth
  /** False when the sound is off or its volume at zero. */
  canHear: boolean
  onTurnSoundOn: () => void
  onBack: () => void
}

/** Only proves that the pieces fit together: the exercise itself comes next. */
export function SingingScreen({ settings, onChange, synth, canHear, onTurnSoundOn, onBack }: SingingScreenProps) {
  const melody = useMelody(synth)
  const tonic = TONICS.major[0]!
  const fifth = degreeNote(droneNote(tonic, settings.droneRegister), '5')

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div>
        <Button variant="ghost" className="-ml-5" onClick={onBack}>Retour à l’accueil</Button>
        <h1 className="text-2xl font-bold">{TITLE}</h1>
        <p className="text-muted">{DESCRIPTION}</p>
      </div>
      {canHear ? (
        <>
          <DroneControls synth={synth} tonic={tonic} settings={settings} onChange={onChange} />
          <Button variant="secondary" onClick={() => void melody.play([fifth])}>Écouter le 5</Button>
          {melody.blocked && <p role="status">Le son n’a pas démarré. Touche encore le bouton.</p>}
        </>
      ) : (
        <Button onClick={onTurnSoundOn}>Activer le son</Button>
      )}
    </div>
  )
}
