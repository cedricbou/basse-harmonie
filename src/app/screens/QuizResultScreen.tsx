// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef } from 'react'
import { Button } from '../../components/Button'
import { ArrowIcon, CheckIcon, CrossIcon } from '../../components/icons'
import type { IntervalId } from '../../core/interval'
import { mistakenPairs, PASS_SCORE, type LessonStep } from '../../lessons'
import type { SessionState } from '../../session'
import { theInterval } from '../wording'

export interface QuizResultScreenProps {
  session: SessionState
  step: LessonStep
  /** The step to advise, null when all are passed. */
  next: LessonStep | null
  onCompare: (pair: readonly [IntervalId, IntervalId]) => void
  onRedo: () => void
  onNext: (step: LessonStep) => void
  onLessons: () => void
}

export function QuizResultScreen({ session, step, next, onCompare, onRedo, onNext, onLessons }: QuizResultScreenProps) {
  const { score, results } = session
  const passed = score >= PASS_SCORE
  const pairs = mistakenPairs(results)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 py-8">
      <header>
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-bold outline-none!">{step.title} : quiz terminé</h1>
        <p className="mt-2 text-5xl font-bold tabular-nums" data-testid="score">
          {score} <span className="text-2xl text-muted">sur {results.length}</span>
        </p>
        <p className={`mt-2 flex items-center gap-2 font-semibold ${passed ? 'text-ok' : 'text-bad'}`}>
          {passed ? <CheckIcon /> : <CrossIcon />}
          {passed ? 'Étape réussie' : `Pas encore réussie : il faut ${PASS_SCORE} bonnes réponses`}
        </p>
      </header>

      {!passed && pairs[0] && (
        <section className="grid gap-3 rounded-xl bg-surface p-5" data-testid="advice">
          <p>
            Reviens comparer {theInterval(pairs[0][0])} et {theInterval(pairs[0][1])} : tu les as pris l’un pour
            l’autre.
          </p>
          <Button onClick={() => onCompare(pairs[0]!)}>Comparer ces deux intervalles</Button>
        </section>
      )}
      {passed && !next && <p>Toutes les étapes sont réussies dans ce sens. Essaie l’autre.</p>}

      <div className="grid gap-3 sm:flex sm:flex-wrap">
        {passed && next && (
          <Button onClick={() => onNext(next)}>
            Étape suivante : {next.title}
            <ArrowIcon className="size-5" />
          </Button>
        )}
        <Button variant="secondary" onClick={onRedo}>Refaire le quiz</Button>
        <Button variant="secondary" onClick={onLessons}>Toutes les étapes</Button>
      </div>
    </main>
  )
}
