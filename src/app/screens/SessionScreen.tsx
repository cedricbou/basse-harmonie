// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef, useState } from 'react'
import type { BassSynth } from '../../audio'
import { Button } from '../../components/Button'
import { Feedback } from '../../components/Feedback'
import { ProgressBar } from '../../components/ProgressBar'
import { getExercise, type Answer } from '../../exercises'
import { currentResult, earChoicesOf, type SessionState } from '../../session'
import { Dialog } from '../Dialog'
import { DisplayAndSoundFields, type SettingsFieldsProps } from '../settingsFields'
import { explain, focusLabel, noOrphans, plural, sessionTitle, speedNote } from '../wording'
import { ExerciseView, type ListeningProps } from './exerciseViews'

export interface SessionScreenProps extends SettingsFieldsProps {
  /** For the questions asked by ear. */
  listening: ListeningProps
  session: SessionState
  synth: BassSynth
  onAnswer: (answer: Answer) => void
  onNext: () => void
  onReplay: () => void
  /** The player is doing something else than answering. */
  onInterrupt: () => void
  /** Leaves a daily session or a quiz, or ends a free one. */
  onQuit: () => void
}

export function SessionScreen({
  session,
  settings,
  onChange,
  synth,
  listening,
  onAnswer,
  onNext,
  onReplay,
  onInterrupt,
  onQuit,
}: SessionScreenProps) {
  const { current, config, results, score, total } = session
  const { notation } = settings
  const result = currentResult(session)
  const answered = result !== null
  const isLast = results.length === total
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [showSettings, setShowSettings] = useState(false)

  useEffect(() => {
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [current.id])

  // Enter carries on wherever the focus is, except on a control with its own use of it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return
      // A key held down must not answer, then skip the explanation.
      if (event.repeat) return event.preventDefault()
      // Also skips the very key press that has just answered.
      if (!answered || event.defaultPrevented) return
      if ((event.target as Element).closest?.('button, dialog')) return
      event.preventDefault()
      onNext()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <main className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-3 px-4 pb-4 pt-2 sm:gap-5">
      <header className="grid gap-1">
        <div className="flex items-center justify-between">
          <Button variant="ghost" className="-ml-3 px-3!" onClick={onQuit}>
            {config.mode === 'free' ? 'Terminer' : 'Quitter'}
          </Button>
          <p className="hidden font-semibold sm:block">{config.mode === 'daily' ? getExercise(current.exercise).title : sessionTitle(config)}</p>
          <Button variant="ghost" className="-mr-3 px-3!" onClick={() => {
              onInterrupt()
              setShowSettings(true)
            }}>
            Son et notation
          </Button>
        </div>
        {total !== null ? (
          <ProgressBar value={results.length} max={total} label={sessionTitle(config)} />
        ) : (
          <p className="text-sm text-muted">
            {results.length === 0
              ? `Entraînement libre${config.mode === 'free' && config.focus ? `, ${focusLabel(config.focus)}` : ''}`
              : `${plural(score, 'bonne réponse', 'bonnes réponses')} sur ${results.length}`}
          </p>
        )}
      </header>

      <div className="mx-auto grid w-full grid-cols-[minmax(0,1fr)] gap-3">
        <div className={`mx-auto grid w-full grid-cols-[minmax(0,1fr)] gap-3 ${current.exercise === 'fretboard' ? '' : 'max-w-2xl'}`}>
          <ExerciseView
            question={current}
            result={result}
            level={config.level}
            earChoices={earChoicesOf(config)}
            notation={notation}
            onAnswer={onAnswer}
            headingRef={headingRef}
            listening={listening}
          />
        </div>
        {result && (
          <div className="mx-auto w-full max-w-2xl">
            <Feedback
              key={current.id}
              correct={result.check.correct}
              onReplay={settings.sound ? onReplay : undefined}
              onNext={onNext}
              nextLabel={isLast ? 'Voir le bilan' : 'Suivante'}
              autoFocusNext
              note={config.mode === 'lesson' ? null : speedNote(result)}
            >
              {noOrphans(explain(result, notation))}
            </Feedback>
          </div>
        )}
      </div>

      {showSettings && (
        <Dialog title="Son et notation" onClose={() => setShowSettings(false)}>
          <DisplayAndSoundFields settings={settings} onChange={onChange} synth={synth} />
          <Button onClick={() => setShowSettings(false)}>Reprendre</Button>
        </Dialog>
      )}
    </main>
  )
}
