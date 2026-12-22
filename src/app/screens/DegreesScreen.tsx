// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState } from 'react'
import type { BassSynth } from '../../audio'
import { Button } from '../../components/Button'
import { ArrowIcon } from '../../components/icons'
import { SegmentedControl } from '../../components/SegmentedControl'
import { TONICS } from '../../core/degree'
import {
  isFinished, isStagePassed, KEYS_TO_PASS, nextStage, passedTonics, resultsOf, SERIES_LENGTH, type DegreesData, type SeriesConfig,
} from '../../degrees'
import { DESCRIPTION, keyName, PASS_RULE, stageName, TITLE } from '../../degrees/wording'
import type { Settings } from '../../stats'
import { DroneControls } from '../DroneControls'
import { SoundOff } from '../relativeEarFields'
import { DegreesProgress } from './degrees/DegreesProgress'
import { Explore } from './degrees/Explore'
import { KeyFields, ResolveField } from './degrees/parts'
import { SeriesResult } from './degrees/SeriesResult'
import { SeriesView } from './degrees/SeriesView'
import { useDegreePath } from './degrees/useDegreePath'
import { useSeries } from './degrees/useSeries'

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

type Tab = 'explore' | 'quiz' | 'progress'

export function DegreesScreen({ data, onUpdate, settings, onChange, synth, canHear, onTurnSoundOn, onBack }: DegreesScreenProps) {
  const [tab, setTab] = useState<Tab>('explore')
  const player = useDegreePath(synth)
  const controls = useSeries({ synth, player, data, onUpdate, register: settings.droneRegister })
  const { notation } = settings
  const { run } = controls
  const tonic = TONICS[data.mode][data.tonic]!

  function start(config: SeriesConfig) {
    // The next series starts from there too.
    onUpdate((latest) => ({ ...latest, mode: config.mode, level: config.level, tonic: config.tonic }))
    controls.start(config)
  }

  /** A melody would go on in the former key. */
  const cutting = <T,>(change: (value: T) => void) => (value: T) => {
    player.stop()
    change(value)
  }

  if (run && isFinished(run.series)) {
    return (
      <SeriesResult
        run={run}
        data={data}
        notation={notation}
        onStart={start}
        onQuit={controls.quit}
      />
    )
  }
  if (run && canHear) {
    return (
      <SeriesView
        run={run}
        controls={controls}
        player={player}
        data={data}
        onUpdate={onUpdate}
        settings={settings}
        onChange={onChange}
        synth={synth}
      />
    )
  }

  const passed = passedTonics(resultsOf(data, data)).length
  const next = isStagePassed(data, data) ? nextStage(data, (stage) => isStagePassed(data, stage)) : null
  return (
    <div className="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)] gap-5">
      <div>
        <Button variant="ghost" className="-ml-5" onClick={onBack}>Retour à l’accueil</Button>
        <h1 className="text-2xl font-bold">{TITLE}</h1>
        <p className="text-muted">{DESCRIPTION}</p>
      </div>
      <SegmentedControl<Tab>
        label="Partie"
        hideLabel
        options={[
          { value: 'explore', label: 'Explorer' },
          { value: 'quiz', label: 'Quiz' },
          { value: 'progress', label: 'Résultats' },
        ]}
        value={tab}
        onChange={(value) => {
          player.stop()
          // Only the first part has a button to stop it. A series starts it again.
          if (value !== 'explore') synth.drone.stop()
          setTab(value)
        }}
      />
      {!canHear && tab !== 'progress' ? (
        <SoundOff onTurnSoundOn={onTurnSoundOn} />
      ) : (
        <>
          {player.blocked && (
            <p role="alert" className="rounded-lg bg-accent-soft p-4">
              Le son n’a pas démarré. Touche de nouveau le bouton pour réessayer.
            </p>
          )}
          {tab === 'explore' && (
            <Explore data={data} synth={synth} player={player} tonic={tonic} settings={settings} />
          )}
          {tab === 'quiz' && (
            <section className="grid gap-3 rounded-xl bg-surface p-4">
              <p>
                {SERIES_LENGTH} questions en {keyName(data.mode, data.tonic, notation)}. Écoute la phrase d’installation,
                puis trouve chaque degré.
              </p>
              <Button className="min-h-14 text-lg" onClick={() => start(data)}>
                Commencer la série
                <ArrowIcon />
              </Button>
              <p className="text-sm text-muted">
                {passed >= KEYS_TO_PASS
                  ? next
                    ? `Niveau réussi. Pour la suite : ${stageName(next)}.`
                    : 'Tous les niveaux sont réussis, en majeur et en mineur.'
                  : `Tonalités réussies à ce niveau : ${passed} sur ${KEYS_TO_PASS}. ${PASS_RULE}`}
              </p>
            </section>
          )}
          {tab === 'progress' ? (
            <DegreesProgress data={data} onUpdate={onUpdate} notation={notation} />
          ) : (
            <>
              <KeyFields data={data} onUpdate={cutting(onUpdate)} notation={notation} />
              {tab === 'quiz' && <ResolveField data={data} onUpdate={onUpdate} />}
              <DroneControls
                synth={synth}
                tonic={tonic}
                button={false}
                settings={settings}
                onChange={(patch) => (patch.droneRegister ? cutting(onChange)(patch) : onChange(patch))}
              />
            </>
          )}
        </>
      )}
    </div>
  )
}
