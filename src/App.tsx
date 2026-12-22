import { useEffect, useRef, useState } from 'react'
import { Dialog } from './app/Dialog'
import { screenFromHash, writeHash, type Screen } from './app/screen'
import { HomeScreen } from './app/screens/HomeScreen'
import { ProgressScreen } from './app/screens/ProgressScreen'
import { SessionScreen } from './app/screens/SessionScreen'
import { SettingsScreen } from './app/screens/SettingsScreen'
import { SummaryScreen } from './app/screens/SummaryScreen'
import { createBassSynth } from './audio'
import { Button } from './components/Button'
import type { Answer, ExerciseId } from './exercises'
import {
  createSession,
  currentResult,
  isComplete,
  randomSeed,
  sessionReducer,
  type SessionConfig,
  type SessionState,
} from './session'
import {
  browserStorage,
  deriveWeights,
  loadSettings,
  loadStats,
  recordAnswer,
  recordDailySession,
  resetStats,
  saveSettings,
  saveStats,
  type Settings,
  type Stats,
} from './stats'

const storage = browserStorage()
const synth = createBassSynth()

/**
 * What appears after a tap may sit right under the finger: a second tap this
 * close (ms) is a double tap, not a decision.
 */
const DOUBLE_TAP = 300

const TABS: readonly { screen: Screen; label: string }[] = [
  { screen: 'accueil', label: 'Accueil' },
  { screen: 'progres', label: 'Progrès' },
  { screen: 'reglages', label: 'Réglages' },
]

/** State whose latest value is readable at once, so that handlers can act on it exactly once. */
function useLatest<T>(initial: () => T) {
  const [value, setValue] = useState(initial)
  const ref = useRef(value)
  const set = (next: T) => {
    ref.current = next
    setValue(next)
  }
  return { value, ref, set }
}

export default function App() {
  const settings = useLatest<Settings>(() => loadSettings(storage))
  const stats = useLatest<Stats>(() => loadStats(storage))
  const session = useLatest<SessionState | null>(() => null)
  const screen = useLatest<Screen>(() => {
    // A session does not survive a reload.
    const wanted = screenFromHash(window.location.hash)
    return wanted === 'seance' ? 'accueil' : wanted
  })
  const [canSave, setCanSave] = useState(storage !== null)
  /** Where to go once the player confirms leaving the daily session. */
  const [leavingTo, setLeavingTo] = useState<Screen | null>(null)
  const answeredAt = useRef(0)

  const { volume, notation } = settings.value
  useEffect(() => synth.setVolume(volume), [volume])

  // --- Navigation

  function go(next: Screen) {
    synth.stop()
    setLeavingTo(null)
    if (next !== 'seance') session.set(null)
    screen.set(next)
    writeHash(next)
    window.scrollTo(0, 0)
  }

  /** Same, but asks first when it would interrupt a daily session. */
  function leave(next: Screen) {
    const current = session.ref.current
    if (current?.config.mode === 'daily' && current.status !== 'finished') setLeavingTo(next)
    else go(next)
  }

  useEffect(() => {
    const onHashChange = () => {
      const wanted = screenFromHash(window.location.hash)
      if (wanted === screen.ref.current) return
      if (wanted === 'seance') return go('accueil')
      leave(wanted)
      // Not left yet: the URL must keep matching the screen.
      writeHash(screen.ref.current)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  })

  // Another tab may have played or changed settings.
  useEffect(() => {
    const onStorage = () => {
      stats.set(loadStats(storage))
      settings.set(loadSettings(storage))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  })

  // --- Data

  function changeSettings(patch: Partial<Settings>) {
    settings.set({ ...settings.ref.current, ...patch })
    if (patch.sound === false) synth.stop()
    setCanSave(saveSettings(storage, settings.ref.current))
  }

  function updateStats(next: Stats) {
    stats.set(next)
    setCanSave(saveStats(storage, next))
  }

  // --- Session. Side effects belong to these handlers, never to React effects.

  function start(mode: { mode: 'daily' } | { mode: 'free'; exercise: ExerciseId }) {
    synth.unlock()
    const { level, direction } = settings.ref.current
    const exercise = mode.mode === 'free' ? mode.exercise : undefined
    const config: SessionConfig = {
      ...mode,
      level,
      direction,
      weights: deriveWeights(stats.ref.current, { exercise, direction }),
    }
    session.set(createSession(config, { seed: randomSeed(), now: performance.now() }))
    go('seance')
  }

  function playCurrent() {
    const question = session.ref.current?.current.question
    if (question && settings.ref.current.sound) synth.playInterval(question.start, question.target)
  }

  function answer(given: Answer) {
    const before = session.ref.current
    const now = performance.now()
    if (!before || now - before.shownAt < DOUBLE_TAP) return
    const after = sessionReducer(before, { type: 'answer', answer: given, now })
    if (after === before) return
    answeredAt.current = now
    session.set(after)
    playCurrent()
    const { question, check } = currentResult(after)!
    updateStats(recordAnswer(stats.ref.current, question, check.correct))
  }

  function next() {
    const before = session.ref.current
    const now = performance.now()
    if (!before || now - answeredAt.current < DOUBLE_TAP) return
    const { config } = before
    const weights =
      config.mode === 'free'
        ? deriveWeights(stats.ref.current, { exercise: config.exercise, direction: config.direction })
        : undefined
    const after = sessionReducer(before, { type: 'next', now, weights })
    if (after === before) return
    synth.stop()
    session.set(after)
    if (config.mode === 'daily' && isComplete(after)) {
      updateStats(
        recordDailySession(stats.ref.current, { score: after.score, total: after.results.length }, new Date()),
      )
    }
  }

  function quit() {
    const current = session.ref.current
    if (current?.config.mode === 'free' && current.results.length > 0) {
      synth.stop()
      session.set(sessionReducer(current, { type: 'finish' }))
    } else {
      leave('accueil')
    }
  }

  // --- Screens

  const current = session.value
  if (screen.value === 'seance' && current) {
    if (current.status === 'finished') {
      return (
        <SummaryScreen
          session={current}
          notation={notation}
          onRedo={() => start(current.config)}
          onHome={() => go('accueil')}
        />
      )
    }
    return (
      <>
        <SessionScreen
          session={current}
          settings={settings.value}
          onChange={changeSettings}
          synth={synth}
          onAnswer={answer}
          onNext={next}
          onReplay={playCurrent}
          onQuit={quit}
        />
        {leavingTo && (
          <Dialog title="Quitter la session ?" onClose={() => setLeavingTo(null)}>
            <p>
              Elle ne comptera pas comme session du jour. Les réponses déjà données restent dans tes
              statistiques.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Button onClick={() => setLeavingTo(null)}>Continuer</Button>
              <Button variant="secondary" onClick={() => go(leavingTo)}>Quitter la session</Button>
            </div>
          </Dialog>
        )}
      </>
    )
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-x-6 py-3">
        <p className="py-1 font-bold">Basse et harmonie</p>
        <nav aria-label="Navigation principale" className="-mx-3 flex">
          {TABS.map((tab) => (
            <button
              key={tab.screen}
              type="button"
              aria-current={tab.screen === screen.value ? 'page' : undefined}
              onClick={() => go(tab.screen)}
              className="min-h-11 px-3 font-medium text-muted underline-offset-8 hover:text-ink aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-3"
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>
      {!canSave && (
        <p role="status" className="mb-4 rounded-lg bg-bad-soft p-3 text-sm">
          Ton navigateur bloque l’enregistrement. Tu peux jouer, mais tes résultats et tes réglages
          seront perdus en fermant la page.
        </p>
      )}
      <main className="pt-2">
        {screen.value === 'progres' ? (
          <ProgressScreen
            stats={stats.value}
            level={settings.value.level}
            onReset={() => stats.set(resetStats(storage))}
          />
        ) : screen.value === 'reglages' ? (
          <SettingsScreen settings={settings.value} onChange={changeSettings} synth={synth} />
        ) : (
          <HomeScreen
            stats={stats.value}
            settings={settings.value}
            onChange={changeSettings}
            onStartDaily={() => start({ mode: 'daily' })}
            onStartFree={(exercise) => start({ mode: 'free', exercise })}
          />
        )}
      </main>
    </div>
  )
}
