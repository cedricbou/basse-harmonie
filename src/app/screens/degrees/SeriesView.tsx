// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef } from 'react'
import type { BassSynth } from '../../../audio'
import { Button } from '../../../components/Button'
import { ArrowIcon, CheckIcon, CrossIcon, ReplayIcon } from '../../../components/icons'
import { ProgressBar } from '../../../components/ProgressBar'
import { choiceLabel, degreeChoice, getDegree, installationPhrase, levelChoices, TONICS } from '../../../core/degree'
import { formatNote } from '../../../core/note'
import { isAnswered, isRight, type DegreesData } from '../../../degrees'
import { choiceSpoken, givenAnswer, keyName, verdict } from '../../../degrees/wording'
import type { Settings } from '../../../stats'
import { DroneButton } from '../../DroneControls'
import { VolumeField } from '../../settingsFields'
import { DegreePath, ResolveField, type Update } from './parts'
import type { DegreePlayer } from './useDegreePath'
import type { Run, SeriesControls } from './useSeries'

const PATH_LABELS = { installation: 'Tonalité', comparison: 'Ta réponse, puis la bonne', resolution: 'Résolution' }

export function SeriesView({ run, controls, player, data, onUpdate, settings, onChange, synth }: {
  run: Run
  controls: SeriesControls
  player: DegreePlayer
  data: DegreesData
  onUpdate: Update
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  synth: BassSynth
}) {
  const { series, installing, heard, explained } = run
  const { mode, level, tonic, index, questions, answers } = series
  const { notation } = settings
  const answered = isAnswered(series)
  const given = answers[index]
  const right = given !== undefined && isRight(given)
  const choices = levelChoices(mode, level)
  const { path, step } = player

  // Follows the buttons that come and go, for the keyboard. The page must not jump.
  const nextRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const target = answered ? nextRef.current : panelRef.current
    target?.focus({ preventScroll: true })
  }, [answered, index, installing])

  return (
    <div className="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-bold">{keyName(mode, tonic, notation)}</h1>
        <Button variant="ghost" className="-mr-3 px-3!" onClick={controls.quit}>Quitter la série</Button>
      </div>
      <ProgressBar value={answers.length} max={questions.length} label="Série" />

      <div
        ref={panelRef}
        tabIndex={-1}
        className={`grid min-h-32 content-center gap-2 rounded-xl p-4 outline-none! ${
          given ? (right ? 'bg-ok-soft' : 'bg-bad-soft') : 'bg-surface'
        }`}
      >
        <div role="status">
          {installing ? (
            <p className="text-lg font-semibold">Écoute : le 1, c’est le repos.</p>
          ) : given ? (
            <>
              <p className={`flex items-center gap-2 text-xl font-bold ${right ? 'text-ok' : 'text-bad'}`}>
                {right ? <CheckIcon className="size-6" /> : <CrossIcon className="size-6" />}
                {verdict(given, right)}
              </p>
              {!right && <p>{givenAnswer(given)}</p>}
            </>
          ) : (
            <p className="text-lg font-semibold">Quel degré entends-tu ?</p>
          )}
        </div>
        {installing && (
          <DegreePath label={PATH_LABELS.installation} degrees={installationPhrase(mode)} step={step} />
        )}
        {given && (
          // Same height before and after, so that nothing moves under the finger.
          <div className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1">
            {path && (path.kind === 'comparison' || path.kind === 'resolution') && (
              <DegreePath label={PATH_LABELS[path.kind]} degrees={path.degrees} step={step} />
            )}
            {explained && controls.note && (
              <p className="font-semibold" data-testid="name">
                {getDegree(given.asked).label} = {formatNote(controls.note, notation)}
              </p>
            )}
          </div>
        )}
      </div>
      {player.blocked && (
        <p role="alert" className="rounded-lg bg-bad-soft p-3">Le son n’a pas démarré. Touche « Réécouter ».</p>
      )}

      {!installing && (
        <div
          role="group"
          aria-label="Degrés"
          className={`grid gap-2 ${choices.length > 3 ? 'grid-cols-4' : 'grid-cols-3'}`}
        >
          {choices.map((id) => {
            const isCorrect = given && degreeChoice(given.asked) === id
            const isWrong = given && !isCorrect && given.chosen === id
            const tone = isCorrect
              ? 'bg-ok-soft text-ok ring-2 ring-ok'
              : isWrong
                ? 'bg-bad-soft text-bad ring-2 ring-bad'
                : given || !heard
                  ? 'bg-sunk text-muted'
                  : 'bg-surface text-ink shadow-[inset_0_-2px_0_var(--line-strong)] hover:bg-accent-soft active:translate-y-px'
            return (
              <button
                key={id}
                type="button"
                disabled={!heard || answered}
                aria-label={`${choiceSpoken(id)}${isCorrect ? ', bonne réponse' : isWrong ? ', ta réponse, incorrecte' : ''}`}
                onClick={() => controls.answer(id)}
                className={`flex min-h-14 items-center justify-center gap-0.5 rounded-lg px-0.5 text-lg font-bold whitespace-nowrap transition-colors ${tone}`}
              >
                {isCorrect && <CheckIcon className="size-4" />}
                {isWrong && <CrossIcon className="size-4" />}
                {choiceLabel(id)}
              </button>
            )
          })}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {installing ? (
          <>
            <Button variant="secondary" className="px-3!" onClick={() => void controls.install()}>
              <ReplayIcon />
              Réécouter
            </Button>
            <Button className="px-3!" onClick={controls.ask}>
              Commencer
              <ArrowIcon />
            </Button>
          </>
        ) : given ? (
          <>
            <Button variant="secondary" className="px-3!" onClick={right ? controls.replay : () => void controls.compare()}>
              <ReplayIcon />
              {right ? 'Réécouter' : 'Comparer'}
            </Button>
            <Button variant="secondary" className="px-3!" onClick={() => void controls.resolve()}>
              <ReplayIcon />
              Résoudre
            </Button>
          </>
        ) : (
          <Button variant="secondary" className="col-span-2" onClick={controls.replay}>
            <ReplayIcon />
            Réécouter
          </Button>
        )}
        {!installing && (
          // Always there: another button in its place would catch a double tap.
          <Button ref={nextRef} className="col-span-2" disabled={!given} onClick={controls.next}>
            {answers.length === questions.length ? 'Voir le bilan' : 'Suivante'}
            <ArrowIcon />
          </Button>
        )}
      </div>

      <DroneButton synth={synth} tonic={TONICS[mode][tonic]!} settings={settings} />
      <details className="group rounded-xl bg-surface">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between px-4 font-medium">
          Volumes et résolution
          <ArrowIcon className="size-5 rotate-90 text-accent group-open:-rotate-90" />
        </summary>
        <div className="grid gap-4 p-4 pt-2">
          <VolumeField label="Volume du bourdon" value={settings.droneVolume} onChange={(droneVolume) => onChange({ droneVolume })} />
          <VolumeField label="Volume des notes" value={settings.volume} min={0.05} onChange={(volume) => onChange({ volume })} />
          <ResolveField data={data} onUpdate={onUpdate} />
        </div>
      </details>
    </div>
  )
}
