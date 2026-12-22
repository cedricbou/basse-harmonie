import { describe, expect, it } from 'vitest'
import type { Position } from '../core/fretboard'
import { transpose, type Direction, type IntervalId } from '../core/interval'
import { parseNote } from '../core/note'
import { checkAnswer, type Answer, type ExerciseQuestion } from '../exercises'
import type { SessionResult } from '../session'
import { answerLabel, explain, recap } from './wording'

function result(start: string, interval: IntervalId, direction: Direction, answer: Answer): SessionResult {
  const from = parseNote(start)!
  const base = {
    id: 'q1',
    question: { start: from, interval, direction, target: transpose(from, interval, direction)! },
  }
  const question: ExerciseQuestion =
    answer.exercise === 'fretboard'
      ? { ...base, exercise: 'fretboard', startPosition: { string: 3, fret: 3 } }
      : { ...base, exercise: answer.exercise }
  return { question, answer, check: checkAnswer(question, answer), elapsedMs: 0 }
}
const fret = (string: Position['string'], n: number): Answer => ({
  exercise: 'fretboard',
  position: { string, fret: n },
})

describe('explain', () => {
  it('explains an enharmonic spelling', () => {
    const r = result('C2', '3m', 'asc', { exercise: 'spelling', letter: 'D', accidental: 1 })
    expect(explain(r, 'solfege')).toBe(
      'Même son, mais une tierce mineure au-dessus de Do s’écrit Mi♭, pas Ré♯. Une tierce couvre 3 noms de notes : Do, Ré, Mi.',
    )
  })
  it('explains an enharmonic octave', () => {
    const r = result('C#2', '8ve', 'asc', { exercise: 'spelling', letter: 'D', accidental: -1 })
    expect(explain(r, 'solfege')).toContain('Une octave garde le même nom de note.')
  })
  it('points out a right letter and uses the singular', () => {
    const r = result('C2', '2m', 'desc', { exercise: 'spelling', letter: 'B', accidental: -1 })
    expect(explain(r, 'solfege')).toBe(
      'Bon nom de note, mauvaise altération. Il fallait Si, pas Si♭ : une seconde mineure en dessous de Do, soit 1 demi-ton.',
    )
  })
  it('tells a 4A from a 5d', () => {
    const r = result('C2', '4A', 'asc', { exercise: 'staff', interval: '5d' })
    expect(explain(r, 'anglo')).toBe(
      'Même nombre de demi-tons (6), mais de C à F♯ on compte 4 noms de notes (C, D, E, F) : c’est une quarte augmentée, pas une quinte diminuée.',
    )
  })
  it('explains fretboard mistakes', () => {
    // C2 (string 3, fret 3) up a minor third: Eb2, string 3 fret 6.
    expect(explain(result('C2', '3m', 'asc', fret(1, 8)), 'solfege')).toContain('C’est bien un Mi♭')
    expect(explain(result('C2', '3m', 'asc', fret(3, 0)), 'solfege')).toContain('mauvais sens')
    expect(explain(result('C2', '3m', 'asc', fret(3, 3)), 'solfege')).toContain('note de départ')
    expect(explain(result('C2', '3m', 'asc', fret(3, 4)), 'solfege')).toContain('Tu as joué Ré♭, 1 demi-ton plus haut.')
  })
})

it('summarises a missed question', () => {
  const r = result('C2', '3m', 'asc', fret(1, 8))
  expect(recap(r, 'solfege')).toEqual({ prompt: 'Do, tierce mineure ascendante', solution: 'Mi♭' })
  expect(answerLabel(r, 'solfege')).toBe('Mi♭, à la mauvaise octave')
})
