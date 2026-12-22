// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState } from 'react'
import type { BassSynth } from '../../audio'
import { Button } from '../../components/Button'
import { SegmentedControl } from '../../components/SegmentedControl'
import {
  degreeNote, droneNote, getDegree, resolution, SCALE_MODE_LABELS, SCALE_MODES, SCALES, TONICS, type DegreeId, type ScaleMode,
} from '../../core/degree'
import type { DegreesData } from '../../degrees'
import { DESCRIPTION, TITLE } from '../../degrees/wording'
import type { Settings } from '../../stats'
import { DroneControls } from '../DroneControls'
import { useMelody } from '../useMelody'

export interface DegreesScreenProps {
  data: DegreesData
  /** Changes what is saved, from its latest value. Call it from an event handler. */
  onUpdate: (change: (data: DegreesData) => DegreesData) => void
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  synth: BassSynth
  /** False when the sound is off or its volume at zero. */
  canHear: boolean
  onTurnSoundOn: () => void
  onBack: () => void
}

/** Only proves that the pieces fit together: the exercise itself comes next. */
export function DegreesScreen({ data, onUpdate, settings, onChange, synth, canHear, onTurnSoundOn, onBack }: DegreesScreenProps) {
  const melody = useMelody(synth)
  const [path, setPath] = useState<readonly DegreeId[]>([])
  const tonic = TONICS[data.mode][0]!
  const drone = droneNote(tonic, settings.droneRegister)

  function play(id: DegreeId) {
    const degrees = resolution(data.mode, id)
    setPath(degrees)
    void melody.play(degrees.map((degree) => degreeNote(drone, degree)))
  }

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
          <SegmentedControl<ScaleMode>
            label="Mode"
            options={SCALE_MODES.map((value) => ({ value, label: SCALE_MODE_LABELS[value] }))}
            value={data.mode}
            onChange={(mode) => onUpdate((latest) => ({ ...latest, mode }))}
          />
          <div role="group" aria-label="Degrés" className="grid grid-cols-4 gap-2">
            {SCALES[data.mode].map((id) => (
              <Button
                key={id}
                variant={melody.step !== null && id === path[melody.step] ? 'primary' : 'secondary'}
                aria-label={getDegree(id).spoken}
                onClick={() => play(id)}
              >
                {getDegree(id).label}
              </Button>
            ))}
          </div>
          {melody.blocked && <p role="status">Le son n’a pas démarré. Touche encore un degré.</p>}
        </>
      ) : (
        <Button onClick={onTurnSoundOn}>Activer le son</Button>
      )}
    </div>
  )
}
