// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { FRET_COUNT, noteToPositions, STRING_NUMBERS, type Position } from '../core/fretboard'
import type { Direction, IntervalId } from '../core/interval'
import type { Note } from '../core/note'
import { earInterval } from '../exercises'

/** A subjective hint in French, not a definition. */
const COLOURS: Partial<Record<IntervalId, string>> = {
  '2m': 'Très serrée : les deux notes se frottent, tendue.',
  '2M': 'Un simple pas de gamme : proche, mais sans grincer.',
  '3m': 'Plutôt sombre, un peu mélancolique.',
  '3M': 'Plutôt claire, ouverte et stable.',
  '4J': 'Creuse et en suspens, comme un appel.',
  '4A': 'Instable et inquiétant : il ne se pose pas.',
  '5J': 'Pleine, solide et neutre, comme un power chord.',
  '6m': 'Large et un peu douloureuse.',
  '6M': 'Large, chaleureuse et lumineuse.',
  '7m': 'Très large, un peu tendue : une couleur blues.',
  '7M': 'Très large et grinçante : il manque un rien pour l’octave.',
  '8ve': 'La même note, plus haut ou plus bas : elles fusionnent.',
}

export const colourOf = (interval: IntervalId): string => COLOURS[earInterval(interval)]!

const FIRST_TWO = 'les deux premières notes'
const FIRST_TWO_DIFFERENT = 'les deux premières notes différentes'

/** Title and where to find the interval in it. Never the melody itself. */
const TUNES: Record<Direction, Partial<Record<IntervalId, { readonly title: string; readonly where: string }>>> = {
  asc: {
    '2m': { title: 'Les Dents de la mer', where: FIRST_TWO },
    '2M': { title: 'Frère Jacques', where: FIRST_TWO },
    '3m': { title: 'Smoke on the Water', where: `${FIRST_TWO} du riff` },
    '3M': { title: 'Oh When the Saints', where: FIRST_TWO },
    '4J': { title: 'La Marseillaise', where: FIRST_TWO_DIFFERENT },
    '4A': { title: 'Maria (West Side Story)', where: `${FIRST_TWO} du refrain, sur le prénom` },
    '5J': { title: 'Ah ! vous dirai-je, maman', where: FIRST_TWO_DIFFERENT },
    '6M': { title: 'My Bonnie', where: FIRST_TWO },
    '7m': { title: 'Somewhere (West Side Story)', where: FIRST_TWO },
    '7M': { title: 'Take On Me', where: `${FIRST_TWO} du refrain` },
    '8ve': { title: 'Over the Rainbow', where: FIRST_TWO },
  },
  desc: {
    '2m': { title: 'La Lettre à Élise', where: FIRST_TWO },
    '2M': { title: 'Yesterday', where: FIRST_TWO },
    '3m': { title: 'Hey Jude', where: FIRST_TWO },
    '3M': { title: 'Cinquième symphonie de Beethoven', where: FIRST_TWO_DIFFERENT },
    '4J': { title: 'Petite musique de nuit', where: FIRST_TWO },
    '5J': { title: 'The Flintstones', where: `${FIRST_TWO} du chant` },
  },
}

export const tuneOf = (interval: IntervalId, direction: Direction) => TUNES[direction][earInterval(interval)] ?? null

/** Strings crossed and frets moved for a rising interval; the other way round, both are reversed. */
const SHAPES: Partial<Record<IntervalId, readonly [strings: number, frets: number]>> = {
  '2m': [0, 1],
  '2M': [0, 2],
  '3m': [0, 3],
  '3M': [1, -1],
  '4J': [1, 0],
  '4A': [1, 1],
  '5J': [1, 2],
  '6m': [1, 3],
  '6M': [2, -1],
  '7m': [2, 0],
  '7M': [2, 1],
  '8ve': [2, 2],
}

export interface Fingering {
  readonly start: Position
  readonly target: Position
}

/** The usual shape of the interval on the lowest fret where it fits, or else the shortest reach. */
export function fingeringOf(start: Note, target: Note, interval: IntervalId, direction: Direction): Fingering {
  const sign = direction === 'asc' ? 1 : -1
  const [strings, frets] = SHAPES[earInterval(interval)]!
  const shapes = noteToPositions(start)
    .flatMap((from): Fingering[] => {
      const string = STRING_NUMBERS.find((number) => number === from.string - sign * strings)
      const fret = from.fret + sign * frets
      return string && fret >= 0 && fret <= FRET_COUNT ? [{ start: from, target: { string, fret } }] : []
    })
    .sort((a, b) => a.start.fret - b.start.fret)
  if (shapes[0]) return shapes[0]
  const reach = (f: Fingering) => Math.abs(f.start.fret - f.target.fret)
  return noteToPositions(start)
    .flatMap((from) => noteToPositions(target).map((to): Fingering => ({ start: from, target: to })))
    .sort((a, b) => reach(a) - reach(b))[0]!
}

/** "2 cordes plus aiguës, 1 case plus bas", always matching the positions shown. */
export function describeFingering({ start, target }: Fingering): string {
  const strings = start.string - target.string
  const frets = target.fret - start.fret
  const count = (value: number, word: string) => `${Math.abs(value)} ${word}${Math.abs(value) > 1 ? 's' : ''}`
  const many = Math.abs(strings) > 1 ? 's' : ''
  const string =
    strings === 0 ? 'Même corde' : `${count(strings, 'corde')} plus ${strings > 0 ? `aiguë${many}` : `grave${many}`}`
  const fret = frets === 0 ? 'même case' : `${count(frets, 'case')} plus ${frets > 0 ? 'haut' : 'bas'}`
  return `${string}, ${fret}`
}
