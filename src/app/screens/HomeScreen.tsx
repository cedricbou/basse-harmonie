import { useEffect, useState } from 'react'
import { Button } from '../../components/Button'
import { ArrowIcon, CheckIcon } from '../../components/icons'
import { CHAPTERS, type ExerciseId } from '../../exercises'
import { DAILY_TOTAL, dueCards, type Cards } from '../../review'
import { canHear, currentStreak, localDateKey, localDay, type Stats } from '../../stats'
import { DirectionField, LevelField, type SettingsFieldsProps } from '../settingsFields'
import { plural } from '../wording'

export interface HomeScreenProps extends SettingsFieldsProps {
  stats: Stats
  cards: Cards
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

export function HomeScreen({ stats, cards, settings, onChange, onStartDaily, onStartFree }: HomeScreenProps) {
  const now = useNow()
  const today = stats.history.filter(({ date }) => date === localDateKey(now)).at(-1)
  const streak = currentStreak(stats, now)
  const ear = canHear(settings)
  const due = dueCards({ ...settings, cards, today: localDay(now) }).filter(({ exercise }) => ear || exercise !== 'ear')
  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-x-10">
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
        {CHAPTERS.map((chapter) => (
          <section key={chapter.id}>
            <h2 className="text-xl font-bold">{chapter.title}</h2>
            <p className="text-muted">Entraînement libre, sans limite de questions.</p>
            <ul className="mt-3 grid gap-2">
              {chapter.exercises.map(({ id, title, description }) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onStartFree(id)}
                    className="flex w-full items-center gap-4 rounded-lg bg-surface p-4 text-left ring-1 ring-inset ring-line transition-colors hover:bg-accent-soft"
                  >
                    <span className="flex-1">
                      <span className="block text-lg font-semibold">{title}</span>
                      <span className="block text-sm text-muted">{description}</span>
                    </span>
                    <ArrowIcon className="size-5 text-accent" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
