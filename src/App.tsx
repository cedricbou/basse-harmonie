// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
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
import { cardKey, cardOf, loadCards, resetCards, saveCards, type Cards } from './review'
import { useUpdate } from './pwa/update'
import {
  createSession,
  currentResult,
  isComplete,
  randomSeed,
  sessionReducer,
  type SessionAction,
  type SessionConfig,
  type SessionState,
} from './session'
import {
  browserStorage,
  canHear,
  DEFAULT_SETTINGS,
  loadSettings,
  loadStats,
  localDay,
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
  const cards = useLatest<Cards>(() => loadCards(storage))
  const session = useLatest<SessionState | null>(() => null)
  const screen = useLatest<Screen>(() => {
    // A session does not survive a reload.
    const wanted = screenFromHash(window.location.hash)
    return wanted === 'seance' ? 'accueil' : wanted
  })
  const [canSave, setCanSave] = useState(storage !== null)
  /** Where to go once the player confirms leaving the daily session. */
  const [leavingTo, setLeavingTo] = useState<Screen | null>(null)
  /** The last question asked by ear could not be played. */
  const [blocked, setBlocked] = useState(false)
  /** Playback of the question asked by ear: the latest one, and whether it is over. */
  const listening = useRef({ id: 0, playing: false })
  /** When what is on screen last changed. */
  const changedAt = useRef(0)

  const updating = useUpdate() === 'applying'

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
    if (current?.config.mode === 'daily' && current.status !== 'finished') {
      interrupt()
      setLeavingTo(next)
    } else go(next)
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
      cards.set(loadCards(storage))
      settings.set(loadSettings(storage))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  })

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') return
      synth.stop()
      interrupt()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  })

  // --- Data

  function changeSettings(patch: Partial<Settings>) {
    settings.set({ ...settings.ref.current, ...patch })
    if (patch.sound === false) synth.stop()
    setCanSave(saveSettings(storage, settings.ref.current))
  }

  function save(nextStats: Stats, nextCards: Cards = cards.ref.current) {
    stats.set(nextStats)
    cards.set(nextCards)
    const saved = [saveStats(storage, nextStats), saveCards(storage, nextCards)]
    setCanSave(saved.every(Boolean))
  }

  function reset() {
    stats.set(resetStats(storage))
    cards.set(resetCards(storage))
  }

  // --- Session. Side effects belong to these handlers, never to React effects.

  /** Applies an action; null if it made no sense. */
  function dispatch(action: SessionAction): SessionState | null {
    const before = session.ref.current
    if (!before) return null
    const after = sessionReducer(before, action)
    if (after === before) return null
    session.set(after)
    return after
  }

  const interrupt = () => void dispatch({ type: 'interrupt' })
  const reviewContext = () => ({ cards: cards.ref.current, today: localDay(new Date()) })

  function start(mode: { mode: 'daily' } | { mode: 'free'; exercise: ExerciseId }) {
    synth.unlock()
    const { level, direction } = settings.ref.current
    const base = { level, direction }
    const config: SessionConfig =
      mode.mode === 'daily'
        ? { ...base, mode: 'daily', ear: canHear(settings.ref.current) }
        : { ...base, mode: 'free', exercise: mode.exercise }
    const now = performance.now()
    session.set(createSession(config, { seed: randomSeed(), now, ...reviewContext() }))
    changedAt.current = now
    go('seance')
    listen()
  }

  function playCurrent() {
    const question = session.ref.current?.current.question
    return question && settings.ref.current.sound ? synth.playInterval(question.start, question.target) : null
  }

  /** Plays the question itself, when it is asked by ear. Call it from a user gesture. */
  function listen() {
    setBlocked(false)
    const asked = session.ref.current
    if (asked?.current.exercise !== 'ear' || asked.status !== 'answering') return
    if (!canHear(settings.ref.current)) return
    const { started, ended } = playCurrent()!
    const id = listening.current.id + 1
    listening.current = { id, playing: true }
    const isCurrent = () => session.ref.current?.current === asked.current
    void started.then((sounds) => {
      if (!isCurrent()) return
      if (sounds) dispatch({ type: 'heard' })
      else if (listening.current.id === id) setBlocked(true)
    })
    void ended.then(() => {
      if (listening.current.id === id) listening.current.playing = false
      // Cutting the first playback, to hear it again, also starts the clock.
      if (isCurrent()) dispatch({ type: 'ready', now: performance.now() })
    })
  }

  function turnSoundOn() {
    const { volume } = settings.ref.current
    changeSettings({ sound: true, volume: volume || DEFAULT_SETTINGS.volume })
    listen()
  }

  function answer(given: Answer) {
    const now = performance.now()
    if (now - changedAt.current < DOUBLE_TAP) return
    const after = dispatch({ type: 'answer', answer: given, now, ...reviewContext() })
    if (!after) return
    changedAt.current = now
    // Answered while listening: let it finish rather than start over.
    if (!listening.current.playing) playCurrent()
    const result = currentResult(after)!
    const { question, check, elapsedMs } = result
    save(recordAnswer(stats.ref.current, question, check.correct, elapsedMs), {
      ...cards.ref.current,
      [cardKey(cardOf(question))]: result.after,
    })
  }

  function advance(type: 'next' | 'skipEar') {
    const now = performance.now()
    if (now - changedAt.current < DOUBLE_TAP) return
    const after = dispatch({ type, now, ...reviewContext() })
    if (!after) return
    changedAt.current = now
    synth.stop()
    listen()
    if (after.config.mode === 'daily' && isComplete(after)) {
      save(
        recordDailySession(stats.ref.current, { score: after.score, total: after.results.length }, new Date()),
      )
    }
  }

  function quit() {
    const current = session.ref.current
    if (current?.config.mode === 'free' && current.results.length > 0) {
      synth.stop()
      dispatch({ type: 'finish' })
    } else {
      leave('accueil')
    }
  }

  // --- Screens

  // About to reload: no session must start now.
  if (updating) return <p role="status" className="p-8 text-center">Mise à jour…</p>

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
          onNext={() => advance('next')}
          onReplay={playCurrent}
          onInterrupt={interrupt}
          listening={{
            canHear: canHear(settings.value),
            heard: current.answerable,
            blocked,
            onListen: listen,
            onTurnSoundOn: turnSoundOn,
            onSkip: current.config.mode === 'daily' ? () => advance('skipEar') : undefined,
          }}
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
            cards={cards.value}
            settings={settings.value}
            onReset={reset}
          />
        ) : screen.value === 'reglages' ? (
          <SettingsScreen settings={settings.value} onChange={changeSettings} synth={synth} />
        ) : (
          <HomeScreen
            stats={stats.value}
            cards={cards.value}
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
