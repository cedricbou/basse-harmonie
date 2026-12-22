import { HIGHEST_MIDI, isInRange, LOWEST_MIDI, spellingsForMidi } from './fretboard'
import { transpose, type Direction, type IntervalId } from './interval'
import { directionsFor, LEVEL_INTERVALS, type DirectionSetting, type LevelId } from './levels'
import type { Note } from './note'

/** Returns a number in [0, 1), like Math.random. */
export type Rng = () => number

/** Relative weights; a missing interval counts as 1. */
export type IntervalWeights = Partial<Record<IntervalId, number>>

export interface Question {
  readonly start: Note
  readonly interval: IntervalId
  readonly direction: Direction
  readonly target: Note
}

export interface GeneratorOptions {
  readonly level: LevelId
  readonly direction: DirectionSetting
  readonly rng: Rng
  readonly weights?: IntervalWeights
}

const AWKWARD_STARTS: ReadonlySet<string> = new Set(['E1', 'B1', 'C-1', 'F-1'])

/** Playable starts: naturals and single accidentals, without E#, B#, Cb, Fb. */
export const START_NOTES: readonly Note[] = Array.from(
  { length: HIGHEST_MIDI - LOWEST_MIDI + 1 },
  (_, i) => spellingsForMidi(LOWEST_MIDI + i, 1),
)
  .flat()
  .filter((note) => !AWKWARD_STARTS.has(`${note.letter}${note.accidental}`))

/** Every valid question for one interval and direction. */
function candidates(level: LevelId, interval: IntervalId, direction: Direction): Question[] {
  const all = START_NOTES.flatMap((start): Question[] => {
    const target = transpose(start, interval, direction)
    return target && isInRange(target) ? [{ start, interval, direction, target }] : []
  })
  if (level === 'N3') return all
  const simple = all.filter(({ target }) => Math.abs(target.accidental) < 2)
  return simple.length > 0 ? simple : all
}

function pick<T>(items: readonly T[], rng: Rng): T {
  // Clamped so that an rng returning exactly 1 stays in bounds.
  return items[Math.min(Math.floor(rng() * items.length), items.length - 1)]!
}

function pickInterval(
  intervals: readonly IntervalId[],
  weights: IntervalWeights,
  rng: Rng,
): IntervalId {
  const weighted = intervals
    .map((id) => ({ id, weight: weights[id] ?? 1 }))
    .filter(({ weight }) => Number.isFinite(weight) && weight > 0)
  if (weighted.length === 0) return pick(intervals, rng)

  let remaining = rng() * weighted.reduce((sum, { weight }) => sum + weight, 0)
  for (const { id, weight } of weighted) {
    remaining -= weight
    if (remaining < 0) return id
  }
  return weighted[weighted.length - 1]!.id
}

/**
 * Draws a question: interval first (weighted), then direction, then start.
 *
 * The start is drawn from the exhaustive list of valid ones, so there is no
 * retry loop. Every interval has valid starts in both directions, since the
 * fretboard spans 32 semitones.
 *
 * Weights that are zero, negative or not finite exclude the interval; if that
 * excludes the whole level, the draw falls back to equal weights.
 */
export function generateQuestion(options: GeneratorOptions): Question {
  const { level, rng, weights = {} } = options
  const interval = pickInterval(LEVEL_INTERVALS[level], weights, rng)
  const direction = pick(directionsFor(options.direction), rng)
  return pick(candidates(level, interval, direction), rng)
}
