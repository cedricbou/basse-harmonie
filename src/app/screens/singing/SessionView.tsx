// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef, useState } from 'react'
import type { BassSynth } from '../../../audio'
import { Button } from '../../../components/Button'
import { ArrowIcon } from '../../../components/icons'
import { TONICS } from '../../../core/degree'
import { ASSESSMENTS, type SingingState } from '../../../singing'
import {
  ASSESSMENT_LABELS, CHECK_HINT, ENOUGH, INSTALL_TITLE, instruction, OTHER_OCTAVE, phaseText, PRACTICE_ONLY, reveal,
} from '../../../singing/wording'
import type { Settings } from '../../../stats'
import { Dialog } from '../../Dialog'
import { DroneControls } from '../../DroneControls'
import { VolumeField } from '../../settingsFields'
import { noOrphans } from '../../wording'
import type { Singing } from './useSinging'

export interface SessionViewProps {
  singing: Singing
  state: SingingState
  /** The advice for the first check is still to be shown. */
  hint: boolean
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  synth: BassSynth
  onFinish: () => void
}

export function SessionView({ singing, state, hint, settings, onChange, synth, onFinish }: SessionViewProps) {
  const { config, question, phase, turn, attempt, assessment, results } = state
  const [showSound, setShowSound] = useState(false)
  const isDegrees = config.mode === 'degrees'
  const checked = phase === 'checked'
  const practising = attempt > 0
  const title = phase === 'install' ? INSTALL_TITLE : instruction(question.item)

  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [turn, checked, title])

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between">
        <Button variant="ghost" className="-ml-3 px-3!" onClick={onFinish}>Terminer</Button>
        <Button variant="ghost" className="-mr-3 px-3!" onClick={() => setShowSound(true)}>Son</Button>
      </div>

      <div>
        <p className="text-sm text-muted">
          {practising ? 'Nouvel essai, pour t’entraîner' : `Question ${results.length + (assessment ? 0 : 1)}`}
        </p>
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold outline-none!">{title}</h1>
      </div>

      {checked ? (
        <>
          <p role="status" className="rounded-xl bg-surface px-4 py-2.5 text-lg font-semibold">{reveal(question, settings.notation)}</p>
          <div role="group" aria-label="Écouter" className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="col-span-2" onClick={singing.playTarget}>Réécouter la cible</Button>
            <Button variant="secondary" className="px-2!" onClick={singing.playBoth}>Les deux à la suite</Button>
            <Button variant="secondary" className="px-2!" onClick={singing.playTogether}>Les deux ensemble</Button>
          </div>
          {practising ? (
            <p className="text-sm text-muted">{noOrphans(PRACTICE_ONLY)}</p>
          ) : (
            <div role="group" aria-labelledby="singing-assessment" className="grid grid-cols-3 gap-2">
              <p id="singing-assessment" className="col-span-3 font-medium">Et ta note chantée, elle était…</p>
              {ASSESSMENTS.map((id) => (
                <Button
                  key={id}
                  variant={assessment === id ? 'primary' : 'secondary'}
                  className="px-1! leading-tight"
                  aria-pressed={assessment === id}
                  // Nothing to compare with until the target sounds.
                  disabled={!singing.heard}
                  onClick={() => singing.assess(id)}
                >
                  {ASSESSMENT_LABELS[id]}
                </Button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="px-2! leading-tight" disabled={!assessment} onClick={singing.retry}>
              Recommencer cette question
            </Button>
            <Button disabled={!assessment} onClick={singing.next}>
              Suivante
              <ArrowIcon />
            </Button>
          </div>
          {results.length >= ENOUGH && (
            <p className="text-sm text-muted">Déjà {results.length} questions : tu peux t’arrêter là pour aujourd’hui.</p>
          )}
        </>
      ) : (
        <>
          <div className="flex min-h-24 items-center gap-4 rounded-xl bg-surface p-4">
            <span
              aria-hidden="true"
              className={`size-10 shrink-0 rounded-full border-4 border-accent ${phase === 'sing' ? 'bg-accent' : phase === 'imagine' ? 'animate-pulse border-dashed' : 'opacity-40'}`}
            />
            <div>
              <p role="status" className="text-lg font-semibold">{phaseText(phase, config.mode)}</p>
              {phase !== 'install' && <p className="text-sm text-muted">{OTHER_OCTAVE}</p>}
            </div>
          </div>
          {hint && phase !== 'install' && <p className="rounded-xl bg-accent-soft p-4 text-sm">{noOrphans(CHECK_HINT)}</p>}
          <div className="grid gap-3">
            {singing.needsDrone ? (
              <>
                <p>Le bourdon est arrêté.</p>
                <Button onClick={singing.relaunch}>Relancer le bourdon</Button>
              </>
            ) : phase === 'sing' ? (
              <Button onClick={singing.check}>Vérifier</Button>
            ) : (
              <Button variant="secondary" onClick={singing.skip}>{phase === 'install' ? 'Passer' : 'Chanter tout de suite'}</Button>
            )}
            {phase !== 'install' && !singing.needsDrone && (
              <Button variant="secondary" onClick={singing.replayReference}>
                {isDegrees ? 'Réécouter la tonique' : 'Réécouter la note de départ'}
              </Button>
            )}
          </div>
        </>
      )}
      {singing.blocked && !singing.needsDrone && <p role="status">Le son n’a pas démarré. Touche un bouton d’écoute.</p>}

      {showSound && (
        <Dialog title="Son" onClose={() => setShowSound(false)}>
          {isDegrees ? (
            <DroneControls synth={synth} tonic={TONICS[config.scale][config.tonic]!} settings={settings} onChange={onChange} button={false} />
          ) : (
            // Silent notes would turn the whole exercise off.
            <VolumeField label="Volume des notes" value={settings.volume} min={0.05} onChange={(volume) => onChange({ volume })} />
          )}
          <Button onClick={() => setShowSound(false)}>Reprendre</Button>
        </Dialog>
      )}
    </div>
  )
}
