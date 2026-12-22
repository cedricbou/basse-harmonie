// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef } from 'react'
import { Button } from '../../../components/Button'
import { ArrowIcon, CheckIcon } from '../../../components/icons'
import type { Notation } from '../../../core/note'
import {
  confusions, isStagePassed, KEYS_TO_PASS, nextStage, PASS_SCORE, passedTonics, resultsOf, scoreOf, suggestTonic,
  type DegreesData, type SeriesConfig,
} from '../../../degrees'
import { confusionText, INNER_TONIC, keyName, stageName, tonicName } from '../../../degrees/wording'
import { joinList, noOrphans } from '../../wording'
import type { Run } from './useSeries'

const SHOWN_CONFUSIONS = 3

export function SeriesResult({ run: { series, tellInnerTonic }, data, notation, onStart, onQuit }: {
  run: Run
  data: DegreesData
  notation: Notation
  onStart: (config: SeriesConfig) => void
  onQuit: () => void
}) {
  const { mode, level, tonic, answers } = series
  const score = scoreOf(series)
  const passed = passedTonics(resultsOf(data, series))
  const mistakes = confusions(answers).slice(0, SHOWN_CONFUSIONS)
  const stagePassed = isStagePassed(data, series)
  const next = stagePassed ? nextStage(series, (stage) => isStagePassed(data, stage)) : null
  const other = suggestTonic(mode, passed, tonic)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [])

  // Three ways to go on, the most useful one first.
  const change = { label: `Changer de tonalité : ${tonicName(mode, other, notation)}`, config: { mode, level, tonic: other } }
  const redo = { label: `Refaire en ${tonicName(mode, tonic, notation)}`, config: { mode, level, tonic } }
  const ways = score >= PASS_SCORE ? [change, redo] : [redo, change]
  if (next) {
    // The key just played, for one new thing at a time.
    const there = passedTonics(resultsOf(data, next))
    const start = there.includes(tonic) ? suggestTonic(next.mode, there, tonic) : tonic
    ways.unshift({ label: `Essayer le ${stageName(next)}`, config: { ...next, tonic: start } })
  }

  return (
    <div className="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)] gap-5">
      <header>
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-bold outline-none!">
          Série terminée en {keyName(mode, tonic, notation)}
        </h1>
        <p className="mt-2 text-5xl font-bold tabular-nums" data-testid="score">
          {score} <span className="text-2xl text-muted">sur {answers.length}</span>
        </p>
        {score >= PASS_SCORE ? (
          <p className="mt-2 flex items-center gap-2 font-semibold text-ok"><CheckIcon />Tonalité réussie</p>
        ) : (
          <p className="mt-2">Il faut {PASS_SCORE} bonnes réponses pour réussir la tonalité.</p>
        )}
      </header>

      <section className="grid gap-1 rounded-xl bg-surface p-4" data-testid="stage">
        <p className="font-semibold first-letter:uppercase">
          {stageName(series)} : {stagePassed ? 'réussi' : `${passed.length} sur ${KEYS_TO_PASS} tonalités`}
        </p>
        <p className="text-sm text-muted">
          {passed.length > 0
            ? `${passed.length > 1 ? 'Réussies' : 'Réussie'} : ${joinList(passed.map((id) => tonicName(mode, id, notation)))}.`
            : 'Aucune tonalité réussie pour l’instant.'}
        </p>
      </section>

      {mistakes.length > 0 && (
        <section data-testid="confusions">
          <h2 className="font-bold">Ce que tu as confondu</h2>
          <ul className="mt-1 grid gap-0.5">
            {mistakes.map((mistake) => <li key={`${mistake.asked}/${mistake.chosen}`}>{confusionText(mistake)}</li>)}
          </ul>
        </section>
      )}
      {tellInnerTonic && <p className="rounded-lg bg-accent-soft p-4">{noOrphans(INNER_TONIC)}</p>}

      <div className="grid gap-3 sm:flex sm:flex-wrap">
        {ways.map(({ label, config }, i) => (
          <Button key={label} variant={i === 0 ? 'primary' : 'secondary'} onClick={() => onStart(config)}>
            {noOrphans(label)}
            {i === 0 && <ArrowIcon />}
          </Button>
        ))}
        <Button variant="ghost" onClick={onQuit}>Terminer</Button>
      </div>
    </div>
  )
}
