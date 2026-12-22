// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { describe, expect, it, test } from 'vitest'
import type { Position } from '../core/fretboard'
import { transpose, type Direction, type IntervalId } from '../core/interval'
import { parseNote } from '../core/note'
import { checkAnswer, type Answer, type ExerciseQuestion } from '../exercises'
import type { SessionResult } from '../session'
import { answerLabel, explain, recap, speedNote } from './wording'

function result(
  start: string,
  interval: IntervalId,
  direction: Direction,
  answer: Answer,
  elapsedMs: number | null = 0,
): SessionResult {
  const from = parseNote(start)!
  const base = {
    id: 'q1',
    question: { start: from, interval, direction, target: transpose(from, interval, direction)! },
  }
  const question: ExerciseQuestion =
    answer.exercise === 'fretboard'
      ? { ...base, exercise: 'fretboard', startPosition: { string: 3, fret: 3 } }
      : { ...base, exercise: answer.exercise }
  return { question, answer, check: checkAnswer(question, answer), elapsedMs, before: undefined, after: { box: 1, due: 1 } }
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

describe('by ear', () => {
  const heard = (interval: IntervalId, chosen: IntervalId, ms: number | null = 1000) =>
    result('C2', interval, 'asc', { exercise: 'ear', interval: chosen }, ms)

  it('tells what was played', () => {
    expect(explain(heard('5J', '5J'), 'solfege')).toBe('De Do à Sol, c’est une quinte juste ascendante : 7 demi-tons.')
    expect(explain(heard('5J', '4A'), 'solfege')).toContain('7 demi-tons. Un triton en compte 6.')
    expect(recap(heard('5J', '4A'), 'solfege')).toEqual({ prompt: 'De Do à Sol', solution: 'quinte juste' })
    expect(answerLabel(heard('5J', '4A'), 'solfege')).toBe('triton')
  })

  it('makes 4A and 5d a single tritone', () => {
    for (const [interval, name] of [['4A', 'quarte augmentée'], ['5d', 'quinte diminuée']] as const) {
      expect(heard(interval, '4A').check.correct).toBe(true)
      expect(explain(heard(interval, '4A'), 'solfege')).toContain(`c’est un triton ascendant, écrit ici en ${name}`)
      expect(recap(heard(interval, '3M'), 'solfege').solution).toBe('triton')
    }
  })
})

test('speedNote', () => {
  const note = (ms: number | null, answer: Answer = { exercise: 'staff', interval: '3m' }) =>
    speedNote(result('C2', '3m', 'asc', answer, ms))?.replace(/\u00a0/g, ' ')
  expect(note(2449)).toBe('2,4 s : automatique')
  expect(note(4990)).toBe('4,9 s : automatique')
  expect(note(5000)).toBe('5,0 s : juste, vise moins de 5 s')
  expect(note(7100)).toBe('7,1 s : juste, vise moins de 5 s')
  expect(note(7100, fret(3, 6))).toBe('7,1 s : juste, vise moins de 6 s')
  expect(note(null)).toBeUndefined()
  expect(note(1000, { exercise: 'staff', interval: '5J' })).toBeUndefined()
  expect(note(0, { exercise: 'ear', interval: '3m' })).toContain('Avant la fin de l’écoute')
})

it('summarises a missed question', () => {
  const r = result('C2', '3m', 'asc', fret(1, 8))
  expect(recap(r, 'solfege')).toEqual({ prompt: 'Do, tierce mineure ascendante', solution: 'Mi♭' })
  expect(answerLabel(r, 'solfege')).toBe('Mi♭, à la mauvaise octave')
})
