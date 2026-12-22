import { useState } from 'react'
import { Button } from '../../components/Button'
import { getInterval, INTERVALS } from '../../core/interval'
import { LEVEL_INTERVALS, type LevelId } from '../../core/levels'
import { currentStreak, tally, type Stats, type Tally } from '../../stats'
import { Dialog } from '../Dialog'
import { capitalize, formatDay, plural } from '../wording'

/** Below this, a percentage would say more about luck than about the player. */
const MIN_ATTEMPTS = 5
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

export function ProgressScreen({ stats, level, onReset }: { stats: Stats; level: LevelId; onReset: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const rows = INTERVALS.map(({ id, name }) => ({ id, name, value: tally(stats, { interval: id }) }))
  const seen = rows.filter(({ value }) => value.attempts > 0)
  const unseen = rows.filter(({ id, value }) => value.attempts === 0 && LEVEL_INTERVALS[level].includes(id))
  const streak = currentStreak(stats, new Date())
  const sessions = stats.history.slice(-SHOWN_SESSIONS).reverse()
  const isEmpty = seen.length === 0 && sessions.length === 0

  return (
    <div className="mx-auto grid max-w-2xl gap-8">
      <h1 className="text-2xl font-bold">Progrès</h1>
      {isEmpty ? (
        <p>Rien à montrer pour l’instant. Réponds à quelques questions et tes résultats apparaîtront ici.</p>
      ) : (
        <>
          <section>
            <h2 className="text-lg font-bold">Taux d’erreur par intervalle</h2>
            <p className="text-sm text-muted">
              Plus la barre est courte, mieux c’est. Le pourcentage s’affiche à partir de {MIN_ATTEMPTS} réponses.
            </p>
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
          <p>Taux d’erreur, sessions et série seront perdus. Tes réglages sont conservés.</p>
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
