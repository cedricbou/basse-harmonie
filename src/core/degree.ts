// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { transpose, type IntervalId } from './interval'
import type { LevelId } from './levels'
import type { Note } from './note'

/**
 * Degrees of a key, heard against its tonic. Saved by the app: an id never changes.
 *
 * Always counted from the major scale: the minor third is `b3` in minor too.
 * One colour, one name.
 */
export const DEGREE_IDS = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7', '8'] as const
export type DegreeId = (typeof DEGREE_IDS)[number]

/** Also saved. `minor` is the natural minor scale. */
export type ScaleMode = 'major' | 'minor'

export const SCALE_MODES: readonly ScaleMode[] = ['major', 'minor']

/** French labels. */
export const SCALE_MODE_LABELS: Record<ScaleMode, string> = { major: 'Majeur', minor: 'Mineur' }

export interface Degree {
  readonly id: DegreeId
  /** What is displayed: a number, never the name of a note. */
  readonly label: string
  /** The same for a screen reader, in French. */
  readonly spoken: string
  /** Above the tonic. */
  readonly semitones: number
  /** From the tonic, going up. Null for the tonic itself. */
  readonly interval: IntervalId | null
}

const DEGREES: Record<DegreeId, Degree> = {
  '1': { id: '1', label: '1', spoken: '1', semitones: 0, interval: null },
  b2: { id: 'b2', label: '♭2', spoken: '2 bémol', semitones: 1, interval: '2m' },
  '2': { id: '2', label: '2', spoken: '2', semitones: 2, interval: '2M' },
  b3: { id: 'b3', label: '♭3', spoken: '3 bémol', semitones: 3, interval: '3m' },
  '3': { id: '3', label: '3', spoken: '3', semitones: 4, interval: '3M' },
  '4': { id: '4', label: '4', spoken: '4', semitones: 5, interval: '4J' },
  // The ear cannot tell them apart. Spelled as an augmented fourth.
  '#4': { id: '#4', label: '♯4/♭5', spoken: '4 dièse ou 5 bémol', semitones: 6, interval: '4A' },
  '5': { id: '5', label: '5', spoken: '5', semitones: 7, interval: '5J' },
  b6: { id: 'b6', label: '♭6', spoken: '6 bémol', semitones: 8, interval: '6m' },
  '6': { id: '6', label: '6', spoken: '6', semitones: 9, interval: '6M' },
  b7: { id: 'b7', label: '♭7', spoken: '7 bémol', semitones: 10, interval: '7m' },
  '7': { id: '7', label: '7', spoken: '7', semitones: 11, interval: '7M' },
  '8': { id: '8', label: '8', spoken: '8', semitones: 12, interval: '8ve' },
}

export const getDegree = (id: DegreeId): Degree => DEGREES[id]

export const isDegreeId = (value: unknown): value is DegreeId => DEGREE_IDS.includes(value as DegreeId)

/** 1 to 8, from the lowest. */
export const SCALES: Record<ScaleMode, readonly DegreeId[]> = {
  major: ['1', '2', '3', '4', '5', '6', '7', '8'],
  minor: ['1', '2', 'b3', '4', '5', 'b6', 'b7', '8'],
}

/** Degrees that can be played at a level, from the lowest. */
export function levelDegrees(mode: ScaleMode, level: LevelId): readonly DegreeId[] {
  if (level === 'N3') return DEGREE_IDS
  const scale = SCALES[mode]
  return level === 'N2' ? scale : [scale[0]!, scale[2]!, scale[4]!, scale[7]!]
}

/** The answer expected for a degree: 1 and 8 are the same colour, so a single choice. */
export const degreeChoice = (id: DegreeId): DegreeId => (id === '8' ? '1' : id)

/** Choices offered at a level, from the lowest. */
export const levelChoices = (mode: ScaleMode, level: LevelId): readonly DegreeId[] =>
  levelDegrees(mode, level).filter((id) => id !== '8')

/** "1 ou 8" where both are accepted. */
export const choiceLabel = (id: DegreeId): string => (degreeChoice(id) === '1' ? '1 ou 8' : DEGREES[id].label)

/** What pulls each degree back to the nearest tonic, the degree itself first. 5 falls to the lower one. */
const RESOLUTIONS: Record<DegreeId, readonly DegreeId[]> = {
  '1': ['1'],
  b2: ['b2', '1'],
  '2': ['2', '1'],
  b3: ['b3', '2', '1'],
  '3': ['3', '2', '1'],
  // Through the 3 of the mode.
  '4': ['4', '3', '2', '1'],
  '#4': ['#4', '5', '1'],
  '5': ['5', '1'],
  b6: ['b6', '5', '1'],
  '6': ['6', '7', '8'],
  b7: ['b7', '8'],
  '7': ['7', '8'],
  '8': ['8'],
}

/** Degrees to play in turn, starting with `id`. 1 and 8 are already resolved: they come alone. */
export const resolution = (mode: ScaleMode, id: DegreeId): readonly DegreeId[] =>
  id === '4' && mode === 'minor' ? ['4', 'b3', '2', '1'] : RESOLUTIONS[id]

/** Settles the key in the ear before a series. */
export const installationPhrase = (mode: ScaleMode): readonly DegreeId[] =>
  [0, 1, 2, 3, 4, 2, 0].map((i) => SCALES[mode][i]!)

/** A key, whatever the octave. */
export type Tonic = Pick<Note, 'letter' | 'accidental'>

const tonic = (letter: Note['letter'], accidental: Note['accidental'] = 0): Tonic => ({ letter, accidental })

/**
 * The usual key for each of the 12 pitches, from C to B: the one with the
 * fewest accidentals. No degree of the scales needs a double one, but a few
 * outside of them do, such as the b2 of D flat major: this is their right name.
 */
export const TONICS: Record<ScaleMode, readonly Tonic[]> = {
  major: [
    tonic('C'), tonic('D', -1), tonic('D'), tonic('E', -1), tonic('E'), tonic('F'),
    tonic('F', 1), tonic('G'), tonic('A', -1), tonic('A'), tonic('B', -1), tonic('B'),
  ],
  minor: [
    tonic('C'), tonic('C', 1), tonic('D'), tonic('E', -1), tonic('E'), tonic('F'),
    tonic('F', 1), tonic('G'), tonic('G', 1), tonic('A'), tonic('B', -1), tonic('B'),
  ],
}

/** Where the drone sounds. Saved in the settings. */
export type DroneRegister = 'low' | 'mid'

/** French labels. */
export const DRONE_REGISTER_LABELS: Record<DroneRegister, string> = { low: 'Grave', mid: 'Médium' }

/** Sound of the drone. Saved in the settings: never rename one. */
export type DroneTimbreId = 'cello' | 'pad' | 'organ'

export const DEFAULT_DRONE_TIMBRE: DroneTimbreId = 'cello'

/** French labels, in the order they are offered. */
export const DRONE_TIMBRE_LABELS: Record<DroneTimbreId, string> = {
  cello: 'Violoncelle',
  pad: 'Pad doux',
  organ: 'Orgue feutré',
}

/** Sounding pitch of the drone: C2 to B2 in `low`, C3 to B3 in `mid`. */
export const droneNote = ({ letter, accidental }: Tonic, register: DroneRegister): Note => ({
  letter,
  accidental,
  octave: register === 'low' ? 2 : 3,
})

/**
 * The degree to play above a drone: 1 is one octave over it, 8 two octaves.
 * It goes up to B5, far beyond the fretboard: do not feed it to `isInRange`.
 */
export function degreeNote(drone: Note, id: DegreeId): Note {
  const low: Note = { ...drone, octave: drone.octave + 1 }
  const { interval } = DEGREES[id]
  // Never null from the keys above: every one of them is tested.
  return interval ? transpose(low, interval, 'asc')! : low
}
