// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { positionToMidi, spellingsForPosition } from '../core/fretboard'
import type { Question } from '../core/generator'
import { getInterval, type Direction, type IntervalId } from '../core/interval'
import { diatonicIndex, formatNote, fromDiatonicIndex, toMidi, type Notation, type Note } from '../core/note'
import { earInterval, type ExerciseId } from '../exercises'
import { FAST_MS, isFast } from '../review'
import type { SessionResult } from '../session'

/** Keeps French punctuation and numbers from starting a line alone. */
export const noOrphans = (text: string) =>
  text.replace(/ ([:;?!])/g, '\u00a0$1').replace(/(\d) (?=demi-ton)/g, '$1\u00a0').replace(/compte (?=\d)/g, 'compte\u00a0')

/** Every interval name is feminine in French. */
const DIRECTION_ADJECTIVES: Record<Direction, string> = { asc: 'ascendante', desc: 'descendante' }

export const directedName = (interval: IntervalId, direction: Direction) =>
  `${getInterval(interval).name} ${DIRECTION_ADJECTIVES[direction]}`

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const plural = (count: number, singular: string, many = `${singular}s`) =>
  `${count} ${count < 2 ? singular : many}`

const semitoneCount = (count: number) => plural(count, 'demi-ton', 'demi-tons')

/** As offered by ear, where 4A and 5d cannot be told apart. */
export function earLabel(interval: IntervalId): { label: string; name: string } {
  return earInterval(interval) === '4A' ? { label: '4A / 5d', name: 'triton' } : getInterval(interval)
}

/** "3,4 s" */
export const formatSeconds = (ms: number) =>
  `${(ms / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0s`

/** The threshold below which an answer is fast: "5 s". */
export const fastTarget = (exercise: ExerciseId) => `${FAST_MS[exercise] / 1000}\u00a0s`

/** Comment on the response time of a right answer, null when there is nothing to say. */
export function speedNote({ question: { exercise }, check, elapsedMs }: SessionResult): string | null {
  if (!check.correct || elapsedMs === null) return null
  if (exercise === 'ear' && elapsedMs === 0) return 'Avant la fin de l’écoute : automatique'
  // Rounded down: 5,0 s must not be shown as fast, nor 4,96 s as 5,0 s.
  const time = formatSeconds(Math.floor(elapsedMs / 100) * 100)
  return isFast(exercise, elapsedMs) ? `${time} : automatique` : `${time} : juste, vise moins de ${fastTarget(exercise)}`
}

/** "une tierce mineure au-dessus de Do" */
function intervalFrom({ interval, direction, start }: Question, notation: Notation): string {
  const side = direction === 'asc' ? 'au-dessus' : 'en dessous'
  return `une ${getInterval(interval).name} ${side} de ${formatNote(start, notation)}`
}

/** Letter names from one note to the other, both included. */
function letterNames(from: Note, to: Note, notation: Notation): string[] {
  const first = diatonicIndex(from)
  const steps = diatonicIndex(to) - first
  return Array.from({ length: Math.abs(steps) + 1 }, (_, i) =>
    formatNote({ ...fromDiatonicIndex(first + Math.sign(steps) * i), accidental: 0 }, notation),
  )
}

/** Name of the fret played, spelled with the same kind of accidental as the question. */
export function pickedNote(result: SessionResult): Note | null {
  if (result.answer.exercise !== 'fretboard') return null
  const { start, target } = result.question.question
  const spellings = spellingsForPosition(result.answer.position, 1)
  const side = target.accidental || start.accidental
  return (
    (result.check.correct || result.check.octaveOnly
      ? // Same note as the target: keep its spelling, even a double accidental.
        target
      : spellings.find(({ accidental }) => accidental * side >= 0)) ?? spellings[0]!
  )
}

/** What the player answered, for the session summary. */
export function answerLabel(result: SessionResult, notation: Notation): string {
  const { answer } = result
  switch (answer.exercise) {
    case 'spelling':
      return formatNote({ ...answer, octave: 0 }, notation)
    case 'staff':
      return getInterval(answer.interval).name
    case 'ear':
      return earLabel(answer.interval).name
    case 'fretboard': {
      const name = formatNote(pickedNote(result)!, notation)
      return result.check.octaveOnly ? `${name}, à la mauvaise octave` : name
    }
  }
}

/** Explanation shown under the verdict. */
export function explain(result: SessionResult, notation: Notation): string {
  const { answer, check, question: { question } } = result
  const { start, target, interval, direction } = question
  const { name, degree, semitones } = getInterval(interval)
  const startName = formatNote(start, notation)
  const targetName = formatNote(target, notation)
  const generic = name.split(' ')[0]!
  const letters = letterNames(start, target, notation)

  if (answer.exercise === 'ear') {
    const isTritone = earInterval(interval) === '4A'
    const heard = isTritone
      ? `un triton ${direction === 'asc' ? 'ascendant' : 'descendant'}`
      : `une ${directedName(interval, direction)}`
    const spelling = isTritone ? `, écrit ici en ${name}` : ''
    const solution = `De ${startName} à ${targetName}, c’est ${heard}${spelling} : ${semitoneCount(semitones)}.`
    if (check.correct) return solution
    const given = `${earInterval(answer.interval) === '4A' ? 'Un' : 'Une'} ${earLabel(answer.interval).name}`
    return `${solution} ${given} en compte ${getInterval(answer.interval).semitones}.`
  }

  if (check.correct) {
    return answer.exercise === 'staff'
      ? `De ${startName} à ${targetName}, c’est une ${name} : ${semitoneCount(semitones)}.`
      : `${targetName} est bien ${intervalFrom(question, notation)} : ${semitoneCount(semitones)}.`
  }

  switch (answer.exercise) {
    case 'spelling': {
      const given = answerLabel(result, notation)
      if (check.enharmonicOnly) {
        const rule =
          degree === 8
            ? 'Une octave garde le même nom de note.'
            : `Une ${generic} couvre ${degree} noms de notes : ${letters.join(', ')}.`
        return `Même son, mais ${intervalFrom(question, notation)} s’écrit ${targetName}, pas ${given}. ${rule}`
      }
      const hint = answer.letter === target.letter ? 'Bon nom de note, mauvaise altération. ' : ''
      return `${hint}Il fallait ${targetName}, pas ${given} : ${intervalFrom(question, notation)}, soit ${semitoneCount(semitones)}.`
    }
    case 'staff': {
      const given = getInterval(answer.interval)
      if (check.enharmonicOnly) {
        return `Même nombre de demi-tons (${semitones}), mais de ${startName} à ${targetName} on compte ${degree} noms de notes (${letters.join(', ')}) : c’est une ${name}, pas une ${given.name}.`
      }
      return `De ${startName} à ${targetName}, c’est une ${name} : ${semitoneCount(semitones)}. Une ${given.name} en compte ${given.semitones}.`
    }
    case 'fretboard': {
      const way = direction === 'asc' ? 'plus haut' : 'plus bas'
      if (check.octaveOnly) {
        return `C’est bien un ${targetName}, mais pas à la bonne octave. Il fallait celui situé ${semitoneCount(semitones)} ${way} que la note de départ.`
      }
      const given = formatNote(pickedNote(result)!, notation)
      const distance = positionToMidi(answer.position) - toMidi(start)
      const expected = toMidi(target) - toMidi(start)
      const solution = `Il fallait ${targetName}, ${intervalFrom(question, notation)}, soit ${semitoneCount(semitones)} ${way}.`
      if (distance === 0) return `Tu as touché la note de départ. ${solution}`
      if (distance === -expected) return `Bon écart, mais dans le mauvais sens. ${solution}`
      return `${solution} Tu as joué ${given}, ${semitoneCount(Math.abs(distance))} ${distance > 0 ? 'plus haut' : 'plus bas'}.`
    }
  }
}

/** The question in one line and its right answer, for the session summary. */
export function recap(result: SessionResult, notation: Notation): { prompt: string; solution: string } {
  const { exercise, question: { start, target, interval, direction } } = result.question
  const startName = formatNote(start, notation)
  const targetName = formatNote(target, notation)
  if (exercise === 'ear') return { prompt: `De ${startName} à ${targetName}`, solution: earLabel(interval).name }
  return exercise === 'staff'
    ? { prompt: `De ${startName} à ${targetName}`, solution: getInterval(interval).name }
    : { prompt: `${startName}, ${directedName(interval, direction)}`, solution: targetName }
}

/** "lundi 5 janvier", from a YYYY-MM-DD key. */
export function formatDay(key: string): string {
  const [year, month, day] = key.split('-').map(Number) as [number, number, number]
  return new Date(year, month - 1, day).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}
