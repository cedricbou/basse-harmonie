// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState } from 'react'
import type { BassSynth } from '../../audio'
import { Button } from '../../components/Button'
import { chosenItems, type SingingConfig, type SingingData, type SingingItem } from '../../singing'
import { DESCRIPTION, TITLE } from '../../singing/wording'
import type { Settings } from '../../stats'
import { SoundOff } from '../relativeEarFields'
import { FeelingsView, SummaryView } from './singing/ResultViews'
import { SessionView } from './singing/SessionView'
import { SetupView } from './singing/SetupView'
import { useSinging } from './singing/useSinging'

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

export function SingingScreen({ data, onUpdate, settings, onChange, synth, canHear, onTurnSoundOn, onBack }: SingingScreenProps) {
  const singing = useSinging({ data, onUpdate, settings, synth })
  const { state } = singing
  const [view, setView] = useState<'setup' | 'session' | 'summary' | 'feelings'>('setup')

  function start(config: SingingConfig) {
    setView('session')
    singing.start(config)
  }

  function startItems(items: readonly SingingItem[]) {
    const { mode, range, scale, tonic } = data
    if (range) start({ mode, items, range, scale, tonic })
  }

  function close() {
    singing.close()
    setView('setup')
    window.scrollTo(0, 0)
  }

  function finish() {
    synth.stop()
    if (state?.results.length) setView('summary')
    else close()
  }

  if (view === 'summary' && state) {
    return (
      <div className="mx-auto max-w-2xl">
        <SummaryView
          state={state}
          onPractise={(items) => start({ ...state.config, items })}
          onAgain={() => startItems(chosenItems(data))}
          onClose={close}
        />
      </div>
    )
  }
  if (view === 'feelings') {
    return <div className="mx-auto max-w-2xl"><FeelingsView data={data} onClose={close} /></div>
  }
  if (view === 'session' && state && canHear) {
    return (
      <div className="mx-auto max-w-2xl">
        <SessionView
          singing={singing}
          state={state}
          hint={!data.hinted}
          settings={settings}
          onChange={onChange}
          synth={synth}
          onFinish={finish}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto grid max-w-2xl gap-5">
      <div>
        <Button variant="ghost" className="-ml-5" onClick={onBack}>Retour à l’accueil</Button>
        <h1 className="text-2xl font-bold">{TITLE}</h1>
        <p className="text-muted">{DESCRIPTION}</p>
      </div>
      {canHear ? (
        <SetupView
          data={data}
          onUpdate={onUpdate}
          settings={settings}
          onChange={onChange}
          synth={synth}
          onStart={startItems}
          onFeelings={() => {
            synth.stop()
            setView('feelings')
          }}
        />
      ) : (
        <SoundOff onTurnSoundOn={onTurnSoundOn} />
      )}
    </div>
  )
}
