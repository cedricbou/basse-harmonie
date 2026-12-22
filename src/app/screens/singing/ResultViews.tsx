// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '../../../components/Button'
import { ASSESSMENTS, itemKey, itemsAt, toWorkOn, type SingingData, type SingingItem, type SingingState } from '../../../singing'
import { ASSESSMENT_LABELS, DAILY_ADVICE, itemLabel, NOT_A_SCORE } from '../../../singing/wording'
import { noOrphans, plural } from '../../wording'

function Title({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    ref.current?.focus({ preventScroll: true })
  }, [])
  return <h1 ref={ref} tabIndex={-1} className="text-2xl font-bold outline-none!">{children}</h1>
}

/** The end of a series: a feeling per question, no score. */
export function SummaryView({ state, onPractise, onAgain, onClose }: {
  state: SingingState
  onPractise: (items: readonly SingingItem[]) => void
  onAgain: () => void
  onClose: () => void
}) {
  const { results } = state
  const items = toWorkOn(state)
  return (
    <div className="grid gap-5">
      <div>
        <Title>{plural(results.length, 'question chantée', 'questions chantées')}</Title>
        <p className="text-muted">{NOT_A_SCORE} {DAILY_ADVICE}</p>
      </div>
      <ul className="grid grid-cols-3 gap-2 text-center" data-testid="feelings">
        {ASSESSMENTS.map((id) => (
          <li key={id} className="rounded-xl bg-surface p-3">
            <strong className="block text-2xl tabular-nums">{results.filter(({ assessment }) => assessment === id).length}</strong>
            <span className="text-sm">{ASSESSMENT_LABELS[id]}</span>
          </li>
        ))}
      </ul>
      {items.length > 0 && (
        <section className="grid gap-3 rounded-xl bg-surface p-4">
          <h2 className="text-lg font-bold">À retravailler</h2>
          <ul className="grid gap-1">{items.map((item) => <li key={itemKey(item)}>{itemLabel(item)}</li>)}</ul>
          <Button onClick={() => onPractise(items)}>Travailler seulement ça</Button>
        </section>
      )}
      <div className="grid gap-3">
        <Button variant={items.length > 0 ? 'secondary' : 'primary'} onClick={onAgain}>Nouvelle série</Button>
        <Button variant="secondary" onClick={onClose}>Changer les réglages</Button>
      </div>
    </div>
  )
}

/** Every item sung so far, by its last self-assessment. */
export function FeelingsView({ data, onClose }: { data: SingingData; onClose: () => void }) {
  return (
    <div className="grid gap-5">
      <div>
        <Button variant="ghost" className="-ml-5" onClick={onClose}>Retour à l’exercice</Button>
        <Title>Où j’en suis</Title>
        <p className="text-muted">{noOrphans('Ce que tu as ressenti la dernière fois. Rien n’est mesuré : ce n’est pas un score.')}</p>
      </div>
      {[...ASSESSMENTS].reverse().map((id) => {
        const items = itemsAt(data, id)
        return items.length > 0 && (
          <section key={id} className="rounded-xl bg-surface p-4">
            <h2 className="text-lg font-bold">{ASSESSMENT_LABELS[id]}</h2>
            <ul className="mt-2 grid gap-1">
              {items.map((item) => {
                const [, ...counts] = data.results[itemKey(item)]!
                return (
                  <li key={itemKey(item)} className="flex justify-between gap-4">
                    {itemLabel(item)}
                    <span className="shrink-0 text-muted">{counts.reduce((sum, count) => sum + count, 0)} fois</span>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
