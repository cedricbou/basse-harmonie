// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState, type ReactNode } from 'react'
import type { BassSynth } from '../../audio'
import { Button } from '../../components/Button'
import { Fretboard } from '../../components/Fretboard'
import { ArrowIcon, CheckIcon, ReplayIcon } from '../../components/icons'
import { SegmentedControl } from '../../components/SegmentedControl'
import { getInterval, type Direction, type IntervalId } from '../../core/interval'
import { formatNote, toMidi, type Notation, type Note } from '../../core/note'
import { earTarget, sharedStarts } from '../../exercises'
import {
  colourOf,
  describeFingering,
  fingeringOf,
  PASS_SCORE,
  QUIZ_LENGTH,
  tuneOf,
  type LessonStep,
} from '../../lessons'
import { useListen, type HeardInterval } from '../useListen'
import { capitalize, directedEarName, earLabel, noOrphans, plural } from '../wording'

export type StepPhase = 'discover' | 'compare' | 'quiz'

export interface StepScreenProps {
  step: LessonStep
  direction: Direction
  /** Best quiz score so far, if any. */
  best: number | undefined
  /** Where to open the step. */
  initialPhase?: StepPhase
  /** Intervals to compare first. */
  initialPair?: readonly [IntervalId, IntervalId]
  notation: Notation
  canHear: boolean
  synth: BassSynth
  onTurnSoundOn: () => void
  onStartQuiz: () => void
  onBack: () => void
}

/** Not pure: call it from an event handler or a state initializer. */
function randomStart(starts: readonly Note[], current?: Note): Note {
  const others = starts.filter((start) => !current || toMidi(start) !== toMidi(current))
  const choices = others.length > 0 ? others : starts
  return choices[Math.floor(Math.random() * choices.length)]!
}

interface PhaseProps {
  step: LessonStep
  direction: Direction
  notation: Notation
  canHear: boolean
  play: (...intervals: readonly HeardInterval[]) => void
  onContinue: () => void
}

/** One card per interval. */
function Discover({ step, direction, notation, canHear, play, onContinue }: PhaseProps) {
  const { intervals, registers } = step
  const [index, setIndex] = useState(0)
  const [start, setStart] = useState(() => randomStart(sharedStarts([intervals[0]!], direction, registers)))
  const interval = intervals[index]!
  const target = earTarget(start, interval, direction)!
  const { semitones } = getInterval(interval)
  const tune = tuneOf(interval, direction)
  const fingering = fingeringOf(start, target, interval, direction)

  function show(next: number) {
    const starts = sharedStarts([intervals[next]!], direction, registers)
    // The same start, when it fits, makes the next interval easier to compare.
    const same = starts.find((note) => toMidi(note) === toMidi(start))
    setStart(same ?? randomStart(starts))
    setIndex(next)
  }
  function move() {
    const next = randomStart(sharedStarts([interval], direction, registers), start)
    setStart(next)
    play([next, earTarget(next, interval, direction)!])
  }

  return (
    <>
      <div role="group" aria-label="Intervalles de l’étape" className="flex flex-wrap gap-2">
        {intervals.map((id, i) => (
          <button
            key={id}
            type="button"
            aria-pressed={i === index}
            aria-label={earLabel(id).name}
            onClick={() => show(i)}
            className="min-h-11 min-w-11 rounded-lg bg-surface px-3 font-semibold ring-1 ring-inset ring-line-strong aria-pressed:bg-accent aria-pressed:text-on-accent aria-pressed:ring-0"
          >
            {earLabel(id).label}
          </button>
        ))}
      </div>
      <section className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-xl bg-surface p-4" data-testid="card">
        <div>
          <h2 className="text-xl font-bold">{capitalize(directedEarName(interval, direction))}</h2>
          <p className="text-muted">
            {plural(semitones, 'demi-ton')}, ici de {formatNote(start, notation)} à {formatNote(target, notation)}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button className="px-3!" disabled={!canHear} onClick={() => play([start, target])}>
            <ReplayIcon />
            Écouter
          </Button>
          <Button variant="secondary" className="px-3!" disabled={!canHear} onClick={move}>
            Autre départ
          </Button>
        </div>
        <p>{noOrphans(colourOf(interval))}</p>
        {tune && (
          <p>
            Repère : <cite>{noOrphans(tune.title)}</cite>, {tune.where}.
          </p>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <p>
            Sur le manche : <span className="font-semibold">{describeFingering(fingering)}</span>
          </p>
          <Fretboard
            notation={notation}
            markers={[
              { position: fingering.start, kind: 'start', label: formatNote(start, notation) },
              { position: fingering.target, kind: 'target', label: formatNote(target, notation) },
            ]}
          />
        </div>
      </section>
      {index < intervals.length - 1 ? (
        <Button onClick={() => show(index + 1)}>
          Suivant : {earLabel(intervals[index + 1]!).name}
          <ArrowIcon />
        </Button>
      ) : (
        <Button onClick={onContinue}>
          Comparer
          <ArrowIcon />
        </Button>
      )}
    </>
  )
}

function Compare({ step, direction, notation, canHear, play, onContinue, initialPair }: PhaseProps & {
  initialPair?: readonly [IntervalId, IntervalId]
}) {
  const { intervals, registers } = step
  const [pair, setPair] = useState(() =>
    initialPair ? intervals.filter((id) => initialPair.includes(id)) : intervals.slice(0, 2),
  )
  const startsFor = (ids: readonly IntervalId[]) => sharedStarts(ids, direction, registers)
  const [start, setStart] = useState(() => randomStart(startsFor(pair)))
  const heard = (id: IntervalId, from = start): HeardInterval => [from, earTarget(from, id, direction)!]

  function choose(side: number, id: IntervalId) {
    // Choosing the interval of the other side swaps them.
    const next = pair.map((old, i) => (i === side ? id : old === id ? pair[side]! : old))
    setPair(next)
    if (!startsFor(next).some((note) => toMidi(note) === toMidi(start))) setStart(randomStart(startsFor(next)))
  }
  function move() {
    const next = randomStart(startsFor(pair), start)
    setStart(next)
    play(...pair.map((id) => heard(id, next)))
  }

  return (
    <>
      <p>
        Les deux intervalles partent de la même note : {formatNote(start, notation)}. Passe de l’un à l’autre autant de
        fois que tu veux.
      </p>
      {intervals.length > 2 && (
        <div className="grid grid-cols-2 gap-3">
          {pair.map((id, side) => (
            <label key={side} className="grid min-w-0 gap-1.5 text-sm font-medium">
              {side === 0 ? 'Premier' : 'Second'}
              <select
                value={id}
                onChange={(event) => choose(side, event.target.value as IntervalId)}
                className="min-h-12 w-full min-w-0 rounded-lg bg-surface px-2 text-base ring-1 ring-inset ring-line-strong"
              >
                {intervals.map((option) => (
                  <option key={option} value={option}>{capitalize(earLabel(option).name)}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3" data-testid="pair">
        {pair.map((id) => (
          <Button
            key={id}
            className="min-h-24 flex-col gap-1! px-2! leading-tight"
            disabled={!canHear}
            onClick={() => play(heard(id))}
          >
            <ReplayIcon />
            <span>{capitalize(earLabel(id).name)}</span>
            <span className="text-sm font-normal">{plural(getInterval(id).semitones, 'demi-ton')}</span>
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" className="px-3!" disabled={!canHear} onClick={() => play(...pair.map((id) => heard(id)))}>
          À la suite
        </Button>
        <Button variant="secondary" className="px-3!" disabled={!canHear} onClick={move}>Autre départ</Button>
      </div>
      <Button onClick={onContinue}>
        Passer au quiz
        <ArrowIcon />
      </Button>
    </>
  )
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 rounded-lg bg-accent-soft p-4">{children}</div>
}

export function StepScreen({
  step,
  direction,
  best,
  initialPhase = 'discover',
  initialPair,
  notation,
  canHear,
  synth,
  onTurnSoundOn,
  onStartQuiz,
  onBack,
}: StepScreenProps) {
  const [phase, setPhase] = useState(initialPhase)
  const { blocked, play } = useListen(synth)
  const go = (next: StepPhase) => {
    synth.stop()
    setPhase(next)
    window.scrollTo(0, 0)
  }
  const common = { step, direction, notation, canHear, play: (...heard: readonly HeardInterval[]) => void play(...heard) }

  return (
    <div className="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)] gap-4">
      <div>
        <Button variant="ghost" className="-ml-3 px-3!" onClick={onBack}>Toutes les étapes</Button>
        <h1 className="text-2xl font-bold">{step.title}</h1>
        <p className="text-muted">Sens {direction === 'asc' ? 'ascendant' : 'descendant'}</p>
      </div>
      <SegmentedControl<StepPhase>
        label="Partie de l’étape"
        hideLabel
        options={[
          { value: 'discover', label: 'Découvrir' },
          { value: 'compare', label: 'Comparer' },
          { value: 'quiz', label: 'Quiz' },
        ]}
        value={phase}
        onChange={go}
      />
      {!canHear && (
        <Panel>
          <p>Le son est coupé. Cette leçon se fait à l’oreille : il lui faut le son.</p>
          <Button onClick={onTurnSoundOn}>Activer le son</Button>
        </Panel>
      )}
      {blocked && canHear && (
        <Panel>
          <p role="alert">Le son n’a pas démarré. Touche de nouveau le bouton pour réessayer.</p>
        </Panel>
      )}
      {step.registers.includes('low') && phase !== 'quiz' && (
        <p className="text-sm text-muted">
          Un haut-parleur de téléphone rend mal le grave : prends un casque ou un ampli.
        </p>
      )}
      {phase === 'discover' && <Discover {...common} onContinue={() => go('compare')} />}
      {phase === 'compare' && <Compare {...common} initialPair={initialPair} onContinue={() => go('quiz')} />}
      {phase === 'quiz' && (
        <section className="grid gap-4 rounded-xl bg-surface p-5">
          <p>
            {QUIZ_LENGTH} questions sans aide, avec seulement les intervalles de l’étape. Elle est réussie à partir de{' '}
            {PASS_SCORE} bonnes réponses.
          </p>
          {best !== undefined && (
            <p className={best >= PASS_SCORE ? 'flex items-center gap-2 font-semibold text-ok' : 'text-muted'}>
              {best >= PASS_SCORE && <CheckIcon />}
              {best >= PASS_SCORE ? 'Étape réussie. ' : ''}Meilleur score : {best} sur {QUIZ_LENGTH}
            </p>
          )}
          <Button className="min-h-14 text-lg" disabled={!canHear} onClick={onStartQuiz}>
            Commencer le quiz
            <ArrowIcon />
          </Button>
        </section>
      )}
    </div>
  )
}
