// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef } from 'react'
import { Button } from '../../components/Button'
import { getInterval, INTERVALS } from '../../core/interval'
import type { Notation } from '../../core/note'
import { getExercise } from '../../exercises'
import { countsForReview, sessionProgress, type SessionResult, type SessionState } from '../../session'
import { answerLabel, capitalize, plural, recap, sessionTitle } from '../wording'

function weakIntervals(results: readonly SessionResult[]) {
  return INTERVALS.map(({ id }) => {
    const asked = results.filter(({ question }) => question.question.interval === id)
    return { id, attempts: asked.length, errors: asked.filter(({ check }) => !check.correct).length }
  })
    .filter(({ errors }) => errors > 0)
    .sort((a, b) => b.errors - a.errors || b.errors / b.attempts - a.errors / a.attempts)
}

export interface SummaryScreenProps {
  session: SessionState
  notation: Notation
  onRedo: () => void
  /** Back to where the session was started from. */
  onBack: () => void
}

export function SummaryScreen({ session, notation, onRedo, onBack }: SummaryScreenProps) {
  const { config, results, score } = session
  const reviewed = countsForReview(config)
  const { progressed, toReview } = reviewed ? sessionProgress(results) : { progressed: 0, toReview: [] }
  const weak = weakIntervals(results)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <main className="mx-auto grid max-w-2xl gap-8 px-4 py-8">
      <header>
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-bold outline-none!">
          {config.mode === 'daily' ? 'Session du jour terminée' : `${sessionTitle(config)} : bilan`}
        </h1>
        <p className="mt-2 text-5xl font-bold tabular-nums" data-testid="score">
          {score} <span className="text-2xl text-muted">sur {results.length}</span>
        </p>
        <p className="mt-2" data-testid="progress">
          {!reviewed
            ? 'Avec deux choix seulement, c’est plus facile : ces réponses ne changent pas tes cartes'
            : progressed === 0
              ? 'Aucune carte n’a progressé cette fois'
              : `${plural(progressed, 'carte a', 'cartes ont')} progressé`}
          {toReview.length > 0 && `, ${plural(toReview.length, 'carte')} à revoir`}.
        </p>
        {weak.length === 0 && <p className="mt-2 font-semibold text-ok">Aucune erreur, bravo.</p>}
      </header>

      <div className="flex flex-wrap gap-3">
        <Button onClick={onRedo}>{config.mode === 'daily' ? 'Refaire une session' : 'Recommencer'}</Button>
        <Button variant="secondary" onClick={onBack}>{config.mode === 'free' && config.focus ? 'Retour à l’écoute' : 'Retour à l’accueil'}</Button>
      </div>

      {weak.length > 0 && (
        <>
          <section>
            <h2 className="text-lg font-bold">Intervalles à retravailler</h2>
            <ul className="mt-2 grid gap-1">
              {weak.map(({ id, attempts, errors }) => (
                <li key={id} className="flex justify-between gap-4">
                  <span>{capitalize(getInterval(id).name)}</span>
                  <span className="text-muted">{plural(errors, 'erreur')} sur {attempts}</span>
                </li>
              ))}
            </ul>
          </section>
          {toReview.length > 0 && (
          <section>
            <h2 className="text-lg font-bold">Cartes à revoir</h2>
            <p className="text-sm text-muted">Elles reviennent dès ta prochaine session.</p>
            <ul className="mt-2 divide-y divide-line" data-testid="missed">
              {toReview.map((result) => {
                const { prompt, solution } = recap(result, notation)
                return (
                  <li key={result.question.id} className="py-3">
                    <p className="text-sm text-muted">{getExercise(result.question.exercise).title}</p>
                    <p>
                      {prompt} : <strong className="text-ok">{solution}</strong>
                    </p>
                    <p className="text-sm text-muted">Ta réponse : {answerLabel(result, notation)}</p>
                  </li>
                )
              })}
            </ul>
          </section>
          )}
        </>
      )}
    </main>
  )
}
