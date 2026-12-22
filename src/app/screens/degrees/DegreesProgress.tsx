// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { CheckIcon } from '../../../components/icons'
import { choiceLabel } from '../../../core/degree'
import type { Notation } from '../../../core/note'
import {
  degreeScores, frequentConfusions, KEYS_TO_PASS, passedTonics, resultsOf, SERIES_LENGTH, TONIC_IDS, type DegreesData,
  type DegreeScore,
} from '../../../degrees'
import { confusionText, PASS_RULE, stageName, tonicName } from '../../../degrees/wording'
import { MIN_ATTEMPTS } from '../../../stats'
import { formatSeconds, plural } from '../../wording'
import { LevelAndMode, type Update } from './parts'

function Row({ score: { id, right, total, enough, median } }: { score: DegreeScore }) {
  const percent = Math.round((right / Math.max(total, 1)) * 100)
  return (
    <li className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 py-1.5">
      <span className="font-bold">{choiceLabel(id)}</span>
      {enough ? (
        <>
          <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-sunk">
            <span className="block h-full rounded-full bg-ok" style={{ width: `${percent}%` }} />
          </span>
          <span className="text-right tabular-nums">
            <strong>{percent} %</strong>
            <span className="text-sm text-muted"> sur {total}{median !== null && `, ${formatSeconds(median)}`}</span>
          </span>
        </>
      ) : (
        <span className="col-span-2 text-right text-sm text-muted">
          {total === 0 ? 'Aucune réponse' : `${plural(total, 'réponse')}, pas assez`}
        </span>
      )}
    </li>
  )
}

export function DegreesProgress({ data, onUpdate, notation }: { data: DegreesData; onUpdate: Update; notation: Notation }) {
  const results = resultsOf(data, data)
  const passed = passedTonics(results)
  const played = TONIC_IDS.filter((id) => results.best[id] !== undefined)
  const habits = frequentConfusions(results)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="grid gap-4"><LevelAndMode data={data} onUpdate={onUpdate} /></div>
      <section data-testid="keys">
        <h2 className="font-bold">
          {passed.length >= KEYS_TO_PASS ? 'Niveau réussi' : `Tonalités réussies : ${passed.length} sur ${KEYS_TO_PASS}`}
        </h2>
        <p className="text-sm text-muted">{PASS_RULE}</p>
        {played.length > 0 && (
          <ul aria-label="Meilleur score par tonalité" className="mt-2 flex flex-wrap gap-2">
            {played.map((id) => {
              const ok = passed.includes(id)
              return (
                <li key={id} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 ${ok ? 'bg-ok-soft text-ok' : 'bg-sunk'}`}>
                  {ok && <CheckIcon className="size-4" />}
                  <strong>{tonicName(data.mode, id, notation)}</strong>
                  <span className="tabular-nums">{results.best[id]}/{SERIES_LENGTH}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {results.answers.length === 0 ? (
        <p>Aucune réponse au {stageName(data)}. Fais une série et tes résultats apparaîtront ici.</p>
      ) : (
        <>
          <section>
            <h2 className="font-bold">Par degré</h2>
            <p className="text-sm text-muted">
              Bonnes réponses et temps médian, à partir de {MIN_ATTEMPTS} réponses.
            </p>
            <ul className="mt-2 divide-y divide-line" data-testid="degrees">
              {degreeScores(results, data).map((score) => <Row key={score.id} score={score} />)}
            </ul>
          </section>
          <section data-testid="habits">
            <h2 className="font-bold">Confusions fréquentes</h2>
            {habits.length === 0 ? (
              <p className="text-muted">Aucune ne revient assez souvent pour l’instant.</p>
            ) : (
              <ul className="mt-1 grid gap-0.5">
                {habits.map((habit) => (
                  <li key={`${habit.asked}/${habit.chosen}`}>
                    {confusionText(habit)} <span className="text-sm text-muted">sur {habit.total}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
