// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useState } from 'react'
import { Button } from '../../components/Button'
import { ArrowIcon, CheckIcon } from '../../components/icons'
import { CHAPTERS, type ExerciseId } from '../../exercises'
import { LESSONS, nextStep, type LessonProgress } from '../../lessons'
import { DAILY_TOTAL, dueCards, type Cards } from '../../review'
import * as degrees from '../../degrees/wording'
import * as singing from '../../singing/wording'
import { canHear, currentStreak, localDateKey, localDay, type Stats } from '../../stats'
import { applyUpdate, useUpdate } from '../../pwa/update'
import { SHOW_RELATIVE_EAR } from '../features'
import { DirectionField, LevelField, type SettingsFieldsProps } from '../settingsFields'
import { plural } from '../wording'

export interface HomeScreenProps extends SettingsFieldsProps {
  stats: Stats
  cards: Cards
  lessons: LessonProgress
  onLessons: () => void
  onDegrees: () => void
  onSinging: () => void
  onStartDaily: () => void
  onStartFree: (exercise: ExerciseId) => void
}

/** Current date, refreshed when the player comes back to a tab left open. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [])
  return now
}

/** The new version also applies by itself the next time the app is opened. */
function UpdateNotice() {
  const update = useUpdate()
  if (update === 'none') return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 rounded-lg bg-accent-soft px-4 py-1 text-sm md:col-span-2">
      <p role="status" className="py-2">
        {update === 'blocked'
          ? 'Ferme les autres fenêtres de l’application pour la mettre à jour.'
          : 'Nouvelle version disponible'}
      </p>
      <Button variant="ghost" className="-mx-4 px-4! underline" onClick={applyUpdate}>
        {update === 'blocked' ? 'Réessayer' : 'Mettre à jour'}
      </Button>
    </div>
  )
}

function HomeRow({ title, description, onClick }: { title: string; description: string; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-4 rounded-lg bg-surface p-4 text-left ring-1 ring-inset ring-line transition-colors hover:bg-accent-soft"
      >
        <span className="flex-1">
          <span className="block text-lg font-semibold">{title}</span>
          <span className="block text-sm text-muted">{description}</span>
        </span>
        <ArrowIcon className="size-5 text-accent" />
      </button>
    </li>
  )
}

export function HomeScreen({
  stats, cards, lessons, settings, onChange, onLessons, onDegrees, onSinging, onStartDaily, onStartFree,
}: HomeScreenProps) {
  const now = useNow()
  const today = stats.history.filter(({ date }) => date === localDateKey(now)).at(-1)
  const streak = currentStreak(stats, now)
  const ear = canHear(settings)
  const due = dueCards({ ...settings, cards, today: localDay(now) }).filter(({ exercise }) => ear || exercise !== 'ear')
  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-x-10">
      <UpdateNotice />
      <div className="grid content-start gap-8">
        <section className="grid gap-4 rounded-xl bg-surface p-5">
          <div>
            <h1 className="text-2xl font-bold">Session du jour</h1>
            <p className="text-muted">{DAILY_TOTAL} questions, {ear ? 'tous les exercices mélangés' : 'sans l’oreille car le son est coupé'}.</p>
          </div>
          <div>
            {today ? (
              <p className="flex items-center gap-2 font-semibold text-ok">
                <CheckIcon />
                Faite aujourd’hui : {today.score} sur {today.total}
              </p>
            ) : (
              <p className="font-semibold">Pas encore faite aujourd’hui</p>
            )}
            {Object.keys(cards).length > 0 && (
              <p data-testid="due">
                {due.length === 0 ? 'Aucune carte à revoir' : `${plural(due.length, 'carte')} à revoir`} aujourd’hui
              </p>
            )}
            {streak > 0 && (
              <p className="text-muted">
                Série en cours : {plural(streak, 'jour')}
                {today ? '' : '. Joue aujourd’hui pour la prolonger.'}
              </p>
            )}
          </div>
          <Button className="min-h-14 text-lg" onClick={onStartDaily}>
            {today ? 'Refaire une session' : 'Commencer'}
            <ArrowIcon />
          </Button>
        </section>

        <section aria-label="Réglages des questions" className="grid gap-4">
          <LevelField settings={settings} onChange={onChange} />
          <DirectionField settings={settings} onChange={onChange} />
        </section>
      </div>

      <div className="grid content-start gap-8">
        <section>
          <h2 className="text-xl font-bold">Leçons</h2>
          <ul className="mt-3 grid gap-2">
            {LESSONS.map((lesson) => {
              const next = nextStep(lesson, lessons)
              return (
                <HomeRow
                  key={lesson.id}
                  title={lesson.title}
                  description={next ? `Prochaine étape : ${next.title}` : 'Toutes les étapes sont réussies dans ce sens.'}
                  onClick={onLessons}
                />
              )
            })}
          </ul>
        </section>
        {SHOW_RELATIVE_EAR && (
          <section>
            <h2 className="text-xl font-bold">Oreille relative</h2>
            <ul className="mt-3 grid gap-2">
              <HomeRow title={degrees.TITLE} description={degrees.DESCRIPTION} onClick={onDegrees} />
              <HomeRow title={singing.TITLE} description={singing.DESCRIPTION} onClick={onSinging} />
            </ul>
          </section>
        )}
        {CHAPTERS.map((chapter) => (
          <section key={chapter.id}>
            <h2 className="text-xl font-bold">{chapter.title}</h2>
            <p className="text-muted">Entraînement libre, sans limite de questions.</p>
            <ul className="mt-3 grid gap-2">
              {chapter.exercises.map(({ id, title, description }) => (
                <HomeRow key={id} title={title} description={description} onClick={() => onStartFree(id)} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
