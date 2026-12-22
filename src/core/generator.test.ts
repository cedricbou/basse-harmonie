import { describe, expect, it, test } from 'vitest'
import { noteToPositions } from './fretboard'
import { generateQuestion, START_NOTES, type IntervalWeights, type Rng } from './generator'
import { identifyInterval, transpose, type IntervalId } from './interval'
import { LEVEL_INTERVALS, type DirectionSetting, type LevelId } from './levels'

/** mulberry32 */
function seeded(seed: number): Rng {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const EXPECTED: Record<LevelId, IntervalId[]> = {
  N1: ['3m', '3M', '5J', '8ve'],
  N2: ['3m', '3M', '5J', '8ve', '4J', '7m', '7M'],
  N3: ['2m', '2M', '3m', '3M', '4J', '4A', '5d', '5J', '6m', '6M', '7m', '7M', '8ve'],
}

const ALLOWED_STARTS = new Set([
  'C0', 'D0', 'E0', 'F0', 'G0', 'A0', 'B0',
  'C1', 'D1', 'F1', 'G1', 'A1',
  'D-1', 'E-1', 'G-1', 'A-1', 'B-1',
])

function draw(count: number, level: LevelId, direction: DirectionSetting, weights?: IntervalWeights) {
  const rng = seeded(42)
  return Array.from({ length: count }, () => generateQuestion({ level, direction, rng, weights }))
}

test('levels', () => {
  expect(LEVEL_INTERVALS).toEqual(EXPECTED)
})

test('start notes: 20 naturals and 13 black keys spelled two ways', () => {
  expect(START_NOTES).toHaveLength(46)
  expect(new Set(START_NOTES.map((s) => `${s.letter}${s.accidental}`))).toEqual(ALLOWED_STARTS)
})

describe('constraints', () => {
  for (const level of ['N1', 'N2', 'N3'] as const) {
    for (const direction of ['asc', 'desc', 'mixed'] as const) {
      test(`${level} ${direction}`, () => {
        const questions = draw(3000, level, direction)
        for (const q of questions) {
          expect(ALLOWED_STARTS).toContain(`${q.start.letter}${q.start.accidental}`)
          expect(noteToPositions(q.start)).not.toEqual([])
          expect(noteToPositions(q.target)).not.toEqual([])
          expect(transpose(q.start, q.interval, q.direction)).toEqual(q.target)
          expect(identifyInterval(q.start, q.target)).toEqual({
            interval: q.interval,
            direction: q.direction,
          })
          if (level !== 'N3') expect(Math.abs(q.target.accidental)).toBeLessThan(2)
        }
        // Every interval appears in every allowed direction.
        const directions = direction === 'mixed' ? ['asc', 'desc'] : [direction]
        expect(new Set(questions.map((q) => `${q.interval} ${q.direction}`))).toEqual(
          new Set(EXPECTED[level].flatMap((id) => directions.map((d) => `${id} ${d}`))),
        )
      })
    }
  }

  it('allows double accidentals in N3', () => {
    expect(draw(3000, 'N3', 'mixed').some((q) => Math.abs(q.target.accidental) === 2)).toBe(true)
  })
})

describe('weights', () => {
  const count = (weights: IntervalWeights, id: IntervalId) =>
    draw(4000, 'N1', 'mixed', weights).filter((q) => q.interval === id).length

  it('favours heavier intervals', () => {
    // 5 / (5 + 1 + 1 + 1) = 62.5 % of 4000 = 2500
    expect(count({ '5J': 5 }, '5J')).toBeGreaterThan(2350)
    expect(count({ '5J': 5 }, '5J')).toBeLessThan(2650)
  })

  it('excludes zero and invalid weights', () => {
    expect(count({ '3m': 0 }, '3m')).toBe(0)
    expect(count({ '3m': -1 }, '3m')).toBe(0)
    expect(count({ '3m': NaN }, '3m')).toBe(0)
    expect(count({ '3m': Infinity }, '3m')).toBe(0)
  })

  it('falls back to equal weights when everything is excluded', () => {
    const none = { '3m': 0, '3M': 0, '5J': 0, '8ve': 0 }
    expect(new Set(draw(500, 'N1', 'asc', none).map((q) => q.interval)).size).toBe(4)
  })

  it('ignores weights of intervals outside the level', () => {
    expect(count({ '4A': 100 }, '4A')).toBe(0)
  })
})

test('same seed, same questions', () => {
  expect(draw(50, 'N3', 'mixed')).toEqual(draw(50, 'N3', 'mixed'))
})

test.each([0, 0.5, 0.999999, 1])('terminates with a constant rng (%d)', (value) => {
  for (const level of ['N1', 'N2', 'N3'] as const) {
    const q = generateQuestion({ level, direction: 'mixed', rng: () => value })
    expect(transpose(q.start, q.interval, q.direction)).toEqual(q.target)
  }
})
