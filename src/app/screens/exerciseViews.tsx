import { useState, type ReactNode, type Ref } from 'react'
import { Fretboard, type FretboardMarker } from '../../components/Fretboard'
import { IntervalPicker } from '../../components/IntervalPicker'
import { EMPTY_CHOICE, NotePicker } from '../../components/NotePicker'
import { Staff } from '../../components/Staff'
import { noteToPositions } from '../../core/fretboard'
import type { LevelId } from '../../core/levels'
import { formatNote, type Notation } from '../../core/note'
import {
  staffChoices,
  type Answer,
  type ExerciseQuestion,
  type FretboardQuestion,
  type SpellingQuestion,
  type StaffQuestion,
} from '../../exercises'
import type { SessionResult } from '../../session'
import { directedName, pickedNote } from '../wording'

interface ViewProps<Q extends ExerciseQuestion> {
  question: Q
  /** Set once answered. */
  result: SessionResult | null
  /** Level of the session, not of the current settings. */
  level: LevelId
  notation: Notation
  onAnswer: (answer: Answer) => void
  headingRef: Ref<HTMLHeadingElement>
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

/** One view per exercise: a new ExerciseId does not compile until it has its own. */
export function ExerciseView({ question, ...props }: ViewProps<ExerciseQuestion>): ReactNode {
  switch (question.exercise) {
    case 'spelling':
      return <SpellingView key={question.id} question={question} {...props} />
    case 'staff':
      return <StaffView question={question} {...props} />
    case 'fretboard':
      return <FretboardView question={question} {...props} />
  }
}
