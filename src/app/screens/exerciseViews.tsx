// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState, type ReactNode, type Ref } from 'react'
import { Button } from '../../components/Button'
import { Fretboard, type FretboardMarker } from '../../components/Fretboard'
import { CheckIcon, CrossIcon, ReplayIcon } from '../../components/icons'
import { IntervalPicker } from '../../components/IntervalPicker'
import { EMPTY_CHOICE, NotePicker } from '../../components/NotePicker'
import { Staff } from '../../components/Staff'
import { noteToPositions } from '../../core/fretboard'
import type { IntervalId } from '../../core/interval'
import type { LevelId } from '../../core/levels'
import { formatNote, type Notation, type Note } from '../../core/note'
import {
  earInterval,
  mistakenPair,
  staffChoices,
  type Answer,
  type EarQuestion,
  type ExerciseQuestion,
  type FretboardQuestion,
  type SpellingQuestion,
  type StaffQuestion,
} from '../../exercises'
import type { SessionResult } from '../../session'
import { directedName, earLabel, pickedNote } from '../wording'

interface ViewProps<Q extends ExerciseQuestion> {
  question: Q
  /** Set once answered. */
  result: SessionResult | null
  /** Level of the session, not of the current settings. */
  level: LevelId
  /** Choices when asked by ear. */
  earChoices: readonly IntervalId[]
  notation: Notation
  onAnswer: (answer: Answer) => void
  headingRef: Ref<HTMLHeadingElement>
  listening: ListeningProps
}

export interface ListeningProps {
  /** Whether the settings let any sound out. */
  canHear: boolean
  /** The question has sounded at least once. */
  heard: boolean
  /** The browser or the device refused to play. */
  blocked: boolean
  onListen: () => void
  /** Plays any interval, once the question is answered. */
  onPlay: (start: Note, target: Note) => void
  onTurnSoundOn: () => void
  /** Drops the ear questions left; only in a daily session. */
  onSkip?: () => void
}

/** The heading takes focus on each new question. */
function Prompt({ headingRef, children }: { headingRef: Ref<HTMLHeadingElement>; children: ReactNode }) {
  return (
    <h1 ref={headingRef} tabIndex={-1} className="text-center text-xl font-bold outline-none!">
      {children}
    </h1>
  )
}

function SpellingView({ question, result, notation, onAnswer, headingRef }: ViewProps<SpellingQuestion>) {
  const [choice, setChoice] = useState(EMPTY_CHOICE)
  const { start, interval, direction, target } = question.question
  return (
    <>
      <div className="grid gap-3 py-4 text-center sm:py-8">
        <Prompt headingRef={headingRef}>
          <span className="block text-5xl">{formatNote(start, notation)}</span>
          <span className="mt-3 block">{directedName(interval, direction)}</span>
        </Prompt>
        <p className={result ? 'text-3xl font-bold text-ok' : 'text-muted'}>
          {result ? formatNote(target, notation) : 'Quelle est la note d’arrivée ?'}
        </p>
      </div>
      {!result && (
        <NotePicker
          value={choice}
          onChange={setChoice}
          onSubmit={(note) => onAnswer({ exercise: 'spelling', ...note })}
          notation={notation}
        />
      )}
    </>
  )
}

function StaffView({ question, result, level, onAnswer, headingRef }: ViewProps<StaffQuestion>) {
  const { start, target, interval } = question.question
  const chosen = result?.answer.exercise === 'staff' ? result.answer.interval : null
  return (
    <>
      <div className="text-center">
        <Prompt headingRef={headingRef}>Quel est cet intervalle ?</Prompt>
        <p className="text-sm text-muted">La première note est la note de départ.</p>
      </div>
      <Staff notes={[start, target]} className="max-w-xs! sm:max-w-md!" />
      {chosen === null ? (
        <IntervalPicker
          intervals={staffChoices(level)}
          onSelect={(id) => onAnswer({ exercise: 'staff', interval: id })}
        />
      ) : (
        // Once answered only the two intervals to compare matter: it keeps the result on screen.
        chosen !== interval && (
          <IntervalPicker
            intervals={staffChoices(level).filter((id) => id === chosen || id === interval)}
            onSelect={() => {}}
            result={{ chosen, correct: interval }}
          />
        )
      )}
    </>
  )
}

function FretboardView({ question, result, notation, onAnswer, headingRef }: ViewProps<FretboardQuestion>) {
  const { start, target, interval, direction } = question.question
  const markers: FretboardMarker[] = [
    { position: question.startPosition, kind: 'start', label: formatNote(start, notation) },
  ]
  if (result?.answer.exercise === 'fretboard') {
    const picked = result.answer.position
    // Nearest first: a phone may not have room to show them all with the start.
    const distance = (fret: number) => Math.abs(fret - question.startPosition.fret)
    const positions = noteToPositions(target).sort((a, b) => distance(a.fret) - distance(b.fret))
    for (const position of positions) {
      const isPicked = position.string === picked.string && position.fret === picked.fret
      markers.push({ position, kind: isPicked ? 'correct' : 'target', label: formatNote(target, notation) })
    }
    if (!result.check.correct) {
      markers.push({ position: picked, kind: 'wrong', label: formatNote(pickedNote(result)!, notation) })
    }
  }
  return (
    <>
      <div className="text-center">
        <Prompt headingRef={headingRef}>
          {formatNote(start, notation)}, {directedName(interval, direction)}
        </Prompt>
        <p className="text-sm text-muted">
          Touche la case d’arrivée, à la bonne octave.
        </p>
      </div>
      <Fretboard
        markers={markers}
        onSelect={(position) => onAnswer({ exercise: 'fretboard', position })}
        disabled={result !== null}
        notation={notation}
      />
    </>
  )
}

/** Hear again the interval played and the one mistaken for it, from the same note. */
function ListenToBoth({ question, chosen, onPlay }: {
  question: EarQuestion['question']
  chosen: IntervalId
  onPlay: ListeningProps['onPlay']
}) {
  const { start, right, wrong, octaves } = mistakenPair(question, chosen)
  const sides = [
    { interval: question.interval, target: right, role: 'bonne réponse', tone: 'text-ok! ring-ok!', Icon: CheckIcon },
    { interval: chosen, target: wrong, role: 'ta réponse', tone: 'text-bad! ring-bad!', Icon: CrossIcon },
  ]
  return (
    <div className="grid gap-2" data-testid="both">
      <p className="text-center text-sm text-muted">
        Réécoute les deux depuis la même note
        {octaves !== 0 && `, une octave plus ${octaves > 0 ? 'haut' : 'bas'} pour rester sur le manche`}.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {sides.map(({ interval, target, role, tone, Icon }) => (
          <Button
            key={role}
            variant="secondary"
            className={`flex-col gap-0! px-2! leading-tight ring-2! ${tone}`}
            onClick={() => onPlay(start, target)}
          >
            <span className="flex items-center gap-1.5">
              <Icon className="size-4" />
              {earLabel(interval).name}
            </span>
            <span className="flex items-center gap-1.5 text-sm font-normal">
              <ReplayIcon className="size-4" />
              {role}
            </span>
          </Button>
        ))}
      </div>
    </div>
  )
}

function EarView({ question, result, earChoices, onAnswer, headingRef, listening }: ViewProps<EarQuestion>) {
  const { start, target, interval } = question.question
  const { canHear, heard, blocked, onListen, onPlay, onTurnSoundOn, onSkip } = listening
  const chosen = result?.answer.exercise === 'ear' ? earInterval(result.answer.interval) : null
  const correct = earInterval(interval)
  const skip = onSkip && (
    <Button variant="ghost" onClick={onSkip}>Continuer sans les questions à l’oreille</Button>
  )
  if (chosen !== null) {
    return (
      <>
        <Prompt headingRef={headingRef}>Ce que tu as entendu</Prompt>
        <Staff notes={[start, target]} className="max-w-xs! sm:max-w-md!" />
        {chosen !== correct &&
          (canHear ? (
            <ListenToBoth question={question.question} chosen={chosen} onPlay={onPlay} />
          ) : (
            <IntervalPicker
              intervals={earChoices.filter((id) => id === chosen || id === correct)}
              onSelect={() => {}}
              result={{ chosen, correct }}
              describe={earLabel}
            />
          ))}
      </>
    )
  }
  if (!canHear) {
    return (
      <div className="grid justify-items-center gap-4 py-8 text-center">
        <Prompt headingRef={headingRef}>Le son est coupé</Prompt>
        <p>Cet exercice se fait à l’oreille : il lui faut le son.</p>
        <Button onClick={onTurnSoundOn}>Activer le son</Button>
        {skip}
      </div>
    )
  }
  return (
    <>
      <div className="text-center">
        <Prompt headingRef={headingRef}>Quel intervalle entends-tu ?</Prompt>
        <p className="text-sm text-muted">Une note, puis l’autre, puis les deux ensemble.</p>
      </div>
      <Button
        variant={heard && !blocked ? 'secondary' : 'primary'}
        className="mx-auto my-2 min-h-20 w-full max-w-xs text-xl sm:my-6"
        onClick={onListen}
      >
        <ReplayIcon className="size-7" />
        {heard ? 'Réécouter' : 'Écouter'}
      </Button>
      {blocked && (
        <div className="grid justify-items-center gap-1 text-center">
          <p role="alert">Le son n’a pas démarré. Touche « {heard ? 'Réécouter' : 'Écouter'} » pour réessayer.</p>
          {skip}
        </div>
      )}
      <IntervalPicker
        intervals={earChoices}
        onSelect={(id) => onAnswer({ exercise: 'ear', interval: id })}
        disabled={!heard}
        describe={earLabel}
      />
    </>
  )
}

/** One view per exercise: a new ExerciseId does not compile until it has its own. */
export function ExerciseView({ question, ...props }: ViewProps<ExerciseQuestion>): ReactNode {
  switch (question.exercise) {
    case 'spelling':
      return <SpellingView key={question.id} question={question} {...props} />
    case 'staff':
      return <StaffView question={question} {...props} />
    case 'fretboard':
      return <FretboardView question={question} {...props} />
    case 'ear':
      return <EarView question={question} {...props} />
  }
}
