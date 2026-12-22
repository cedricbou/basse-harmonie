// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState } from 'react'
import { Button } from '../../components/Button'
import { ArrowIcon } from '../../components/icons'
import { getInterval, INTERVALS } from '../../core/interval'
import { DIRECTION_LABELS, LEVEL_INTERVALS, LEVEL_LABELS } from '../../core/levels'
import { EXERCISES, type ExerciseId } from '../../exercises'
import { cardKey, cardPool, cardStatus, type Cards, type CardStatus } from '../../review'
import { currentStreak, medianTime, MIN_ATTEMPTS, tally, type Settings, type Stats, type Tally } from '../../stats'
import { Dialog } from '../Dialog'
import { capitalize, fastTarget, formatDay, formatSeconds, plural } from '../wording'

const SHOWN_SESSIONS = 10

function ErrorRate({ label, value: { attempts, errors } }: { label: string; value: Tally }) {
  const percent = Math.round((errors / Math.max(attempts, 1)) * 100)
  const enough = attempts >= MIN_ATTEMPTS
  return (
    <li>
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-medium">{label}</span>
        {enough ? (
          <span className="shrink-0">
            <strong className="tabular-nums">{percent} %</strong>{' '}
            <span className="text-sm text-muted">sur {attempts} réponses</span>
          </span>
        ) : (
          <span className="shrink-0 text-sm text-muted">
            {attempts === 0 ? 'Aucune réponse' : `${plural(attempts, 'réponse')}, pas assez`}
          </span>
        )}
      </div>
      {enough && (
        <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-full bg-sunk">
          <div className="h-full rounded-full bg-bad" style={{ width: `${percent}%` }} />
        </div>
      )}
    </li>
  )
}

function ExerciseProgress({ title, exercise, counts, median }: {
  title: string
  exercise: ExerciseId
  counts: Record<CardStatus, number>
  median: number | null
}) {
  const total = counts.new + counts.learning + counts.acquired
  return (
    <li>
      <p className="font-medium">{title}</p>
      <div aria-hidden="true" className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-sunk">
        <div className="bg-ok" style={{ width: `${(counts.acquired / total) * 100}%` }} />
        <div className="bg-accent" style={{ width: `${(counts.learning / total) * 100}%` }} />
      </div>
      <p className="mt-1 text-sm">
        <span className="font-semibold text-ok">{plural(counts.acquired, 'acquise')}</span>,{' '}
        <span className="font-semibold text-accent">{counts.learning} en cours</span>,{' '}
        <span className="text-muted">{plural(counts.new, 'nouvelle')}</span>
      </p>
      <p className="text-sm text-muted">
        {median === null
          ? 'Temps de réponse : pas encore assez de réponses'
          : `Temps de réponse médian : ${formatSeconds(median)} (vise moins de ${fastTarget(exercise)})`}
      </p>
    </li>
  )
}

export interface ProgressScreenProps {
  stats: Stats
  cards: Cards
  settings: Settings
  /** Answers by ear, lessons included. */
  earAnswers: number
  hasLessons: boolean
  /** Results of the functional ear or of the singing exercise. */
  hasRelativeEar: boolean
  onListening: () => void
  onReset: () => void
}

export function ProgressScreen({
  stats, cards, settings, earAnswers, hasLessons, hasRelativeEar, onListening, onReset,
}: ProgressScreenProps) {
  const { level, direction } = settings
  const [confirming, setConfirming] = useState(false)
  const rows = INTERVALS.map(({ id, name }) => ({ id, name, value: tally(stats, { interval: id }) }))
  const seen = rows.filter(({ value }) => value.attempts > 0)
  const unseen = rows.filter(({ id, value }) => value.attempts === 0 && LEVEL_INTERVALS[level].includes(id))
  const streak = currentStreak(stats, new Date())
  const sessions = stats.history.slice(-SHOWN_SESSIONS).reverse()
  const isEmpty =
    seen.length === 0 &&
    sessions.length === 0 &&
    Object.keys(cards).length === 0 &&
    earAnswers === 0 &&
    !hasLessons &&
    !hasRelativeEar
  const progress = EXERCISES.map(({ id, title }) => {
    const counts = { new: 0, learning: 0, acquired: 0 }
    for (const card of cardPool(level, direction, [id])) counts[cardStatus(cards[cardKey(card)])]++
    return { exercise: id, title, counts, median: medianTime(stats, id) }
  })

  return (
    <div className="mx-auto grid max-w-2xl gap-8">
      <h1 className="text-2xl font-bold">Progrès</h1>
      {isEmpty ? (
        <p>Rien à montrer pour l’instant. Réponds à quelques questions et tes résultats apparaîtront ici.</p>
      ) : (
        <>
          <button
            type="button"
            onClick={onListening}
            className="flex w-full items-center gap-4 rounded-lg bg-surface p-4 text-left ring-1 ring-inset ring-line transition-colors hover:bg-accent-soft"
          >
            <span className="flex-1">
              <span className="block text-lg font-semibold">Écoute</span>
              <span className="block text-sm text-muted">
                Ce que tu reconnais bien ou moins bien à l’oreille : registres, intervalles, confusions.
              </span>
            </span>
            <ArrowIcon className="size-5 text-accent" />
          </button>
          {hasRelativeEar && (
            <p className="-mt-4 text-sm text-muted">
              Les résultats d’oreille fonctionnelle et de chant se trouvent dans ces deux exercices, depuis l’accueil.
            </p>
          )}

          <section>
            <h2 className="text-lg font-bold">Tes cartes</h2>
            <p className="text-sm text-muted">
              {LEVEL_LABELS[level]}, sens {DIRECTION_LABELS[direction].toLowerCase()}. Une carte est un intervalle à
              trouver depuis une note. Elle est acquise après plusieurs bonnes réponses espacées dans le temps.
            </p>
            <ul className="mt-4 grid gap-5" data-testid="cards">
              {progress.map((item) => (
                <ExerciseProgress key={item.exercise} {...item} />
              ))}
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold">Taux d’erreur par intervalle</h2>
            <p className="text-sm text-muted">
              Plus la barre est courte, mieux c’est. Le pourcentage s’affiche à partir de {MIN_ATTEMPTS} réponses.
            </p>
            {seen.length === 0 && <p className="mt-2 text-muted">Aucune réponse pour l’instant.</p>}
            <ul className="mt-4 grid gap-4" data-testid="intervals">
              {seen.map(({ id, name, value }) => (
                <ErrorRate key={id} label={capitalize(name)} value={value} />
              ))}
            </ul>
            {unseen.length > 0 && (
              <p className="mt-4 text-sm text-muted">
                Pas encore vus à ton niveau : {unseen.map(({ id }) => getInterval(id).name).join(', ')}.
              </p>
            )}
          </section>

          <section>
            <h2 className="text-lg font-bold">Taux d’erreur selon le sens</h2>
            <ul className="mt-4 grid gap-4">
              <ErrorRate label="Ascendant" value={tally(stats, { direction: 'asc' })} />
              <ErrorRate label="Descendant" value={tally(stats, { direction: 'desc' })} />
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold">Dernières sessions du jour</h2>
            {streak > 0 && <p className="text-muted">Série en cours : {plural(streak, 'jour')}</p>}
            {sessions.length === 0 ? (
              <p className="mt-2 text-muted">Aucune session du jour terminée.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line" data-testid="history">
                {sessions.map(({ date, score, total }, i) => (
                  <li key={i} className="flex justify-between gap-4 py-2">
                    <span>{capitalize(formatDay(date))}</span>
                    <span className="tabular-nums"><strong>{score}</strong> sur {total}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Button variant="secondary" className="justify-self-start" onClick={() => setConfirming(true)}>
            Effacer mes statistiques
          </Button>
        </>
      )}

      {confirming && (
        <Dialog title="Effacer tes statistiques ?" onClose={() => setConfirming(false)}>
          <p>
            Cartes, temps de réponse, taux d’erreur, réponses à l’oreille, étapes de leçon réussies, résultats
            d’oreille fonctionnelle et de chant, sessions et série seront perdus. Tes réglages et ta tessiture sont
            conservés.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Annuler</Button>
            <Button
              onClick={() => {
                setConfirming(false)
                onReset()
              }}
            >
              Effacer
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
