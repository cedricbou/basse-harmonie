// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef, useState } from 'react'
import { Dialog } from './app/Dialog'
import { screenFromHash, writeHash, type Screen } from './app/screen'
import { DegreesScreen } from './app/screens/DegreesScreen'
import { HomeScreen } from './app/screens/HomeScreen'
import { LessonsScreen } from './app/screens/LessonsScreen'
import { ListeningScreen } from './app/screens/ListeningScreen'
import { ProgressScreen } from './app/screens/ProgressScreen'
import { SessionScreen } from './app/screens/SessionScreen'
import { QuizResultScreen } from './app/screens/QuizResultScreen'
import { SettingsScreen } from './app/screens/SettingsScreen'
import { SingingScreen } from './app/screens/SingingScreen'
import { StepScreen, type StepPhase } from './app/screens/StepScreen'
import { SummaryScreen } from './app/screens/SummaryScreen'
import { createBassSynth } from './audio'
import { Button } from './components/Button'
import { ALL_REGISTERS, lowerMidi } from './core/register'
import { hasDegreesResults, loadDegrees, resetDegrees, saveDegrees, type DegreesData } from './degrees'
import { earInterval, type Answer, type ExerciseId } from './exercises'
import type { IntervalId } from './core/interval'
import {
  loadLessons,
  nextStep,
  recordQuiz,
  resetLessons,
  saveLessons,
  stepKey,
  type Lesson,
  type LessonProgress,
  type LessonStep,
} from './lessons'
import { cardKey, cardOf, loadCards, resetCards, saveCards, type Cards } from './review'
import { useUpdate } from './pwa/update'
import {
  countsForReview,
  createSession,
  currentResult,
  earSource,
  isComplete,
  randomSeed,
  sessionReducer,
  type Focus,
  type QuizConfig,
  type SessionAction,
  type SessionConfig,
  type SessionResult,
  type SessionState,
} from './session'
import { hasSingingResults, loadSinging, resetSinging, saveSinging, type SingingData } from './singing'
import {
  addEarAnswer,
  browserStorage,
  canHear,
  CURRENT_SOUND,
  DEFAULT_SETTINGS,
  earRegisters,
  loadEarLog,
  loadSettings,
  loadStats,
  localDay,
  recordAnswer,
  recordDailySession,
  resetEarLog,
  resetStats,
  saveEarLog,
  saveSettings,
  saveStats,
  type EarLog,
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
  { screen: 'lecons', label: 'Leçons' },
  { screen: 'progres', label: 'Progrès' },
  { screen: 'reglages', label: 'Réglages' },
]

/** The tab a screen belongs to. */
const tabOf = (screen: Screen): Screen =>
  ({ lecon: 'lecons', ecoute: 'progres', degres: 'accueil', chant: 'accueil' } as Partial<Record<Screen, Screen>>)[screen] ??
  screen

type Mode =
  | { readonly mode: 'daily' }
  | { readonly mode: 'free'; readonly exercise: ExerciseId; readonly focus?: Focus }
  | QuizConfig

/** The lesson step on screen, and where to open it. */
interface OpenStep {
  /** Changes each time, to start afresh. */
  readonly id: number
  readonly lesson: Lesson
  readonly step: LessonStep
  readonly phase?: StepPhase
  readonly pair?: readonly [IntervalId, IntervalId]
}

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
  const earLog = useLatest<EarLog>(() => loadEarLog(storage))
  const lessons = useLatest<LessonProgress>(() => loadLessons(storage))
  const degrees = useLatest<DegreesData>(() => loadDegrees(storage))
  const singing = useLatest<SingingData>(() => loadSinging(storage))
  const session = useLatest<SessionState | null>(() => null)
  const opened = useLatest<OpenStep | null>(() => null)
  const screen = useLatest<Screen>(() => {
    // A session does not survive a reload, nor does a lesson step.
    const wanted = screenFromHash(window.location.hash)
    return wanted === 'seance' ? 'accueil' : wanted === 'lecon' ? 'lecons' : wanted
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

  const { sound, volume, droneVolume, droneTimbre, notation } = settings.value
  useEffect(() => synth.setVolume(volume), [volume])
  useEffect(() => synth.drone.setVolume(droneVolume), [droneVolume])
  useEffect(() => synth.drone.setTimbre(droneTimbre), [droneTimbre])
  // Also when another tab turns it off.
  useEffect(() => void (sound || synth.stop()), [sound])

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
      if (wanted === 'lecon' && !opened.ref.current) return go('lecons')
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
      earLog.set(loadEarLog(storage))
      lessons.set(loadLessons(storage))
      degrees.set(loadDegrees(storage))
      singing.set(loadSinging(storage))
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
    setCanSave(saveSettings(storage, settings.ref.current))
  }

  function save(nextStats: Stats, nextCards: Cards = cards.ref.current) {
    stats.set(nextStats)
    cards.set(nextCards)
    const saved = [saveStats(storage, nextStats), saveCards(storage, nextCards)]
    setCanSave(saved.every(Boolean))
  }

  function saveLessonProgress(next: LessonProgress) {
    lessons.set(next)
    setCanSave(saveLessons(storage, next))
  }

  function updateDegrees(change: (data: DegreesData) => DegreesData) {
    degrees.set(change(degrees.ref.current))
    setCanSave(saveDegrees(storage, degrees.ref.current))
  }

  function updateSinging(change: (data: SingingData) => SingingData) {
    singing.set(change(singing.ref.current))
    setCanSave(saveSinging(storage, singing.ref.current))
  }

  function logEarAnswer({ config }: SessionState, { question: { question }, answer, elapsedMs }: SessionResult) {
    if (answer.exercise !== 'ear') return true
    const next = addEarAnswer(earLog.ref.current, {
      day: localDay(new Date()),
      asked: earInterval(question.interval),
      chosen: earInterval(answer.interval),
      direction: question.direction,
      lower: lowerMidi(question),
      ms: elapsedMs,
      source: earSource(config),
      lowNotes: (config.registers ?? ALL_REGISTERS).includes('low'),
      sound: CURRENT_SOUND,
    })
    earLog.set(next)
    return saveEarLog(storage, next)
  }

  function reset() {
    stats.set(resetStats(storage))
    cards.set(resetCards(storage))
    earLog.set(resetEarLog(storage))
    lessons.set(resetLessons(storage))
    degrees.set(resetDegrees(storage, degrees.ref.current))
    singing.set(resetSinging(storage, singing.ref.current))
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

  function start(mode: Mode) {
    synth.unlock()
    const { level, direction } = settings.ref.current
    const base = { level, direction, registers: earRegisters(settings.ref.current) }
    const config: SessionConfig =
      mode.mode === 'lesson'
        ? mode
        : mode.mode === 'daily'
          ? { ...base, mode: 'daily', ear: canHear(settings.ref.current) }
          : { ...base, mode: 'free', exercise: mode.exercise, focus: mode.focus }
    const now = performance.now()
    session.set(createSession(config, { seed: randomSeed(), now, ...reviewContext() }))
    changedAt.current = now
    go('seance')
    listen()
  }

  function openStep(lesson: Lesson, step: LessonStep, where: Pick<OpenStep, 'phase' | 'pair'> = {}) {
    synth.unlock()
    opened.set({ id: performance.now(), lesson, step, ...where })
    go('lecon')
  }

  function startQuiz({ lesson, step }: OpenStep) {
    const { direction } = lessons.ref.current
    const { level } = lesson.parts.find(({ steps }) => steps.includes(step))!
    const { intervals, registers } = step
    // Leaving the quiz comes back to where it was started.
    opened.set({ id: performance.now(), lesson, step, phase: 'quiz' })
    start({ mode: 'lesson', lessonId: lesson.id, stepId: step.id, level, direction, intervals, registers })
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
    synth.unlock()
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
    const logged = logEarAnswer(after, result)
    if (countsForReview(after.config)) {
      save(recordAnswer(stats.ref.current, question, check.correct, elapsedMs), {
        ...cards.ref.current,
        [cardKey(cardOf(question))]: result.after,
      })
    }
    if (!logged) setCanSave(false)
  }

  function advance(type: 'next' | 'skipEar') {
    const now = performance.now()
    if (now - changedAt.current < DOUBLE_TAP) return
    const after = dispatch({ type, now, ...reviewContext() })
    if (!after) return
    changedAt.current = now
    synth.stop()
    listen()
    if (!isComplete(after)) return
    const { config, score, results } = after
    if (config.mode === 'daily') {
      save(recordDailySession(stats.ref.current, { score, total: results.length }, new Date()))
    } else if (config.mode === 'lesson') {
      const key = stepKey(config.lessonId, config.stepId, config.direction)
      saveLessonProgress(recordQuiz(lessons.ref.current, key, score))
    }
  }

  /** Where a session was started from. */
  function origin(config: SessionConfig): Screen {
    if (config.mode === 'lesson') return 'lecon'
    return config.mode === 'free' && config.focus ? 'ecoute' : 'accueil'
  }

  function quit() {
    const current = session.ref.current
    if (current?.config.mode === 'free' && current.results.length > 0) {
      synth.stop()
      dispatch({ type: 'finish' })
    } else {
      leave(current ? origin(current.config) : 'accueil')
    }
  }

  // --- Screens

  // About to reload: no session must start now.
  if (updating) return <p role="status" className="p-8 text-center">Mise à jour…</p>

  /** What both screens of the relative ear are given. */
  const relativeEar = {
    settings: settings.value,
    onChange: changeSettings,
    synth,
    canHear: canHear(settings.value),
    onTurnSoundOn: turnSoundOn,
    onBack: () => go('accueil'),
  }

  const current = session.value
  if (screen.value === 'seance' && current) {
    const step = opened.value
    if (current.status === 'finished' && current.config.mode === 'lesson' && step) {
      const { lesson } = step
      return (
        <QuizResultScreen
          session={current}
          step={step.step}
          next={nextStep(lesson, lessons.value, step.step.id)}
          onCompare={(pair) => openStep(lesson, step.step, { phase: 'compare', pair })}
          onRedo={() => startQuiz(step)}
          onNext={(next) => openStep(lesson, next)}
          onLessons={() => go('lecons')}
        />
      )
    }
    if (current.status === 'finished') {
      return (
        <SummaryScreen
          session={current}
          notation={notation}
          onRedo={() => start(current.config)}
          onBack={() => go(origin(current.config))}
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
            onPlay: synth.playInterval,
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
              aria-current={tab.screen === tabOf(screen.value) ? 'page' : undefined}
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
            earAnswers={earLog.value.length}
            hasLessons={Object.keys(lessons.value.best).length > 0}
            hasRelativeEar={hasDegreesResults(degrees.value) || hasSingingResults(singing.value)}
            onListening={() => go('ecoute')}
            onReset={reset}
          />
        ) : screen.value === 'ecoute' ? (
          <ListeningScreen
            log={earLog.value}
            lowNotes={settings.value.lowNotes}
            notation={notation}
            onFocus={(focus) => start({ mode: 'free', exercise: 'ear', focus })}
            onBack={() => go('progres')}
          />
        ) : screen.value === 'lecon' && opened.value ? (
          <StepScreen
            key={opened.value.id}
            step={opened.value.step}
            direction={lessons.value.direction}
            best={lessons.value.best[stepKey(opened.value.lesson.id, opened.value.step.id, lessons.value.direction)]}
            initialPhase={opened.value.phase}
            initialPair={opened.value.pair}
            notation={notation}
            canHear={canHear(settings.value)}
            synth={synth}
            onTurnSoundOn={turnSoundOn}
            onStartQuiz={() => startQuiz(opened.value!)}
            onBack={() => go('lecons')}
          />
        ) : screen.value === 'lecons' ? (
          <LessonsScreen
            progress={lessons.value}
            onChangeDirection={(direction) => saveLessonProgress({ ...lessons.ref.current, direction })}
            onOpen={(lesson, step) => openStep(lesson, step)}
          />
        ) : screen.value === 'degres' ? (
          <DegreesScreen data={degrees.value} onUpdate={updateDegrees} {...relativeEar} />
        ) : screen.value === 'chant' ? (
          <SingingScreen data={singing.value} onUpdate={updateSinging} {...relativeEar} />
        ) : screen.value === 'reglages' ? (
          <SettingsScreen settings={settings.value} onChange={changeSettings} synth={synth} />
        ) : (
          <HomeScreen
            stats={stats.value}
            cards={cards.value}
            settings={settings.value}
            onChange={changeSettings}
            lessons={lessons.value}
            onLessons={() => go('lecons')}
            onDegrees={() => go('degres')}
            onSinging={() => go('chant')}
            onStartDaily={() => start({ mode: 'daily' })}
            onStartFree={(exercise) => start({ mode: 'free', exercise })}
          />
        )}
      </main>
    </div>
  )
}
