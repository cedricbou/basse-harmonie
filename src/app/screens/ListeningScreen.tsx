// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { ReactNode } from 'react'
import { Button } from '../../components/Button'
import { getRegister, REGISTERS } from '../../core/register'
import { spellingsForMidi } from '../../core/fretboard'
import { formatNote, type Notation } from '../../core/note'
import type { Focus } from '../../session'
import {
  confusedPairs,
  dayToKey,
  directionScore,
  EAR_LOG_LIMIT,
  earScore,
  fullChoice,
  intervalScores,
  MIN_ATTEMPTS,
  MIN_REGISTER_ANSWERS,
  rate,
  registerFinding,
  registerScores,
  soundChanged,
  type EarLog,
  type EarScore,
  type RegisterFinding,
  type Score,
} from '../../stats'
import { capitalize, earLabel, formatDay, formatSeconds, inRegister, joinList, plural, theInterval } from '../wording'

const percent = (score: Score) => `${Math.round(rate(score) * 100)}\u00a0%`

function SuccessRate({ label, detail, score }: { label: string; detail?: string; score: EarScore }) {
  const { right, total, median } = score
  const enough = total >= MIN_ATTEMPTS
  return (
    <li>
      <div className="flex items-baseline justify-between gap-4">
        <span>
          <span className="font-medium">{label}</span>{' '}
          {detail && <span className="whitespace-nowrap text-sm text-muted">{detail}</span>}
        </span>
        {enough && <strong className="shrink-0 tabular-nums">{percent(score)}</strong>}
      </div>
      {enough && (
        <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-sunk">
          <div className="h-full rounded-full bg-accent" style={{ width: `${rate(score) * 100}%` }} />
        </div>
      )}
      <p className="mt-0.5 text-sm text-muted">
        {total === 0
          ? 'Aucune réponse'
          : enough
            ? `${plural(right, 'juste')} sur ${total}${median === null ? '' : `, temps médian ${formatSeconds(median)}`}`
            : `${plural(total, 'réponse')}, pas assez pour un pourcentage`}
      </p>
    </li>
  )
}

function Section({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold">{title}</h2>
      {intro && <p className="text-sm text-muted">{intro}</p>}
      <div className="mt-4 grid gap-4">{children}</div>
    </section>
  )
}

/** The conclusion in one or two sentences: heading, then detail. */
export function conclusion(finding: RegisterFinding): { title: string; detail: string } {
  switch (finding.kind) {
    case 'tooFew':
      return {
        title: 'Pas encore assez de réponses pour comparer les registres',
        detail: `Il manque ${joinList(finding.missing.map(({ id, count }, i) => `${i === 0 ? plural(count, 'réponse') : count} ${inRegister(id)}`))}. Chaque registre en demande au moins ${MIN_REGISTER_ANSWERS}.`,
      }
    case 'noClearGap':
      return {
        title: 'Pas de différence nette entre les registres pour l’instant',
        detail: 'Les écarts ci-dessous peuvent être dus au hasard. Continue : plus il y a de réponses, plus un vrai écart se voit.',
      }
    case 'clearGap': {
      const { harder, easier } = finding
      return {
        title: `Tu reconnais moins bien les intervalles ${inRegister(harder.id)}`,
        detail: `${percent(harder)} de bonnes réponses, contre ${joinList(easier.map((score) => `${percent(score)} ${inRegister(score.id)}`))}. Cet écart a très peu de chances d’être dû au hasard.`,
      }
    }
  }
}

export interface ListeningScreenProps {
  log: EarLog
  lowNotes: boolean
  notation: Notation
  onFocus: (focus: Focus) => void
  onBack: () => void
}

export function ListeningScreen({ log, lowNotes, notation, onFocus, onBack }: ListeningScreenProps) {
  const finding = registerFinding(log, lowNotes)
  const { title, detail } = conclusion(finding)
  const harder = finding.kind === 'clearGap' ? finding.harder.id : null
  const answers = fullChoice(log)
  const apart = earScore(log.filter((answer) => !answers.includes(answer)))
  const confusions = confusedPairs(answers).slice(0, 3)
  const noteName = (midi: number) => formatNote(spellingsForMidi(midi, 1)[0]!, notation, { withOctave: true })

  return (
    <div className="mx-auto grid max-w-2xl gap-8">
      <div>
        <Button variant="ghost" className="-ml-3 px-3!" onClick={onBack}>Progrès</Button>
        <h1 className="text-2xl font-bold">Écoute</h1>
        <p className="text-sm text-muted" data-testid="since">
          {log.length === 0
            ? 'Le registre n’était pas noté jusqu’ici : les mesures commencent avec ta prochaine réponse à l’oreille.'
            : log.length >= EAR_LOG_LIMIT
              ? `Tes ${EAR_LOG_LIMIT} dernières réponses à l’oreille.`
              : `${plural(log.length, 'réponse')} à l’oreille depuis le ${formatDay(dayToKey(log[0]!.day))}. Les précédentes ne notaient pas le registre.`}
        </p>
      </div>

      <section className="grid gap-3 rounded-xl bg-surface p-5" data-testid="conclusion">
        <h2 className="text-xl font-bold">{title}</h2>
        <p>{detail}</p>
        {soundChanged(log, lowNotes) && (
          <p className="text-sm text-muted" data-testid="sound-changed">
            Le son de la basse a changé, et avec lui la difficulté de chaque registre : cette comparaison repart donc de
            zéro. Tes réponses d’avant comptent toujours dans les autres mesures.
          </p>
        )}
        {harder && (
          <Button onClick={() => onFocus({ kind: 'register', register: harder })}>
            Travailler {inRegister(harder)}
          </Button>
        )}
      </section>

      <Section
        title="Par registre"
        intro="Selon la note la plus grave de l’intervalle. Seulement la session du jour et l’entraînement libre à l’oreille, où chaque registre a autant de chances de sortir."
      >
        <ul className="grid gap-4" data-testid="registers">
          {registerScores(log, lowNotes).map((score) => {
            const { label, lowest, highest } = getRegister(score.id)
            return (
              <SuccessRate
                key={score.id}
                label={label}
                detail={score.id === 'high' ? `dès ${noteName(lowest)}` : `${noteName(lowest)} à ${noteName(highest)}`}
                score={score}
              />
            )
          })}
        </ul>
        {!lowNotes && <p className="text-sm text-muted">Les notes graves à l’oreille sont coupées dans tes réglages.</p>}
        <p className="text-sm text-muted">
          Un haut-parleur de téléphone rend mal le grave : il peut suffire à expliquer un score plus faible. Compare au
          casque ou sur un ampli.
        </p>
        <div>
          <p className="mb-1.5 font-medium">S’entraîner dans un seul registre</p>
          <div className="grid grid-cols-3 gap-2">
            {REGISTERS.map(({ id, label }) => (
              <Button key={id} variant="secondary" className="px-2!" onClick={() => onFocus({ kind: 'register', register: id })}>
                {label}
              </Button>
            ))}
          </div>
        </div>
      </Section>

      {answers.length > 0 && (
        <>
          <Section title="Par intervalle" intro="Du mieux au moins bien reconnu.">
            <ul className="grid gap-4" data-testid="intervals">
              {intervalScores(answers).map((score) => (
                <SuccessRate key={score.id} label={capitalize(earLabel(score.id).name)} score={score} />
              ))}
            </ul>
          </Section>

          <Section title="Confusions fréquentes">
            {confusions.length === 0 ? (
              <p className="text-muted">Aucune confusion ne revient assez souvent pour en parler.</p>
            ) : (
              <ul className="grid gap-5" data-testid="confusions">
                {confusions.map((pair) => {
                  const [{ asked, chosen, count, total }, reverse] = pair
                  return (
                    <li key={`${asked}/${chosen}`} className="grid gap-2">
                      <p>
                        Tu prends souvent {theInterval(asked)} pour {theInterval(chosen)} : {count} fois sur {total}.
                        {reverse && ` Et l’inverse ${reverse.count} fois sur ${reverse.total}.`}
                      </p>
                      <Button
                        variant="secondary"
                        className="justify-self-start"
                        onClick={() => onFocus({ kind: 'pair', pair: [asked, chosen] })}
                      >
                        Travailler cette paire
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Section>

          <Section title="Selon le sens">
            <ul className="grid gap-4" data-testid="directions">
              <SuccessRate label="Ascendant" score={directionScore(answers, 'asc')} />
              <SuccessRate label="Descendant" score={directionScore(answers, 'desc')} />
            </ul>
          </Section>
        </>
      )}

      {apart.total > 0 && (
        <Section
          title="Leçons et paires"
          intro="Comptées à part : avec moins de choix, il est plus facile de répondre juste."
        >
          <ul data-testid="apart">
            <SuccessRate label="Quiz et paires ciblées" score={apart} />
          </ul>
        </Section>
      )}
    </div>
  )
}
