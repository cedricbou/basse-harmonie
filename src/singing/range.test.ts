// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import { HIGHEST_LIMIT, isVocalRange, LOWEST_LIMIT, MIN_WIDTH, shiftLimit, VOICE_IDS, VOICES } from './range'

it('starts from two usual voices, G2 to D4 and G3 to D5', () => {
  expect(VOICES.low.range).toEqual({ low: 43, high: 62 })
  expect(VOICES.high.range).toEqual({ low: 55, high: 74 })
  for (const id of VOICE_IDS) expect(isVocalRange(VOICES[id].range)).toBe(true)
})

it('moves one limit by a semitone, never below the smallest width nor out of bounds', () => {
  expect(shiftLimit({ low: 43, high: 62 }, 'low', -1)).toEqual({ low: 42, high: 62 })
  expect(shiftLimit({ low: 43, high: 62 }, 'high', 1)).toEqual({ low: 43, high: 63 })
  const narrow = { low: 50, high: 50 + MIN_WIDTH }
  expect(shiftLimit(narrow, 'low', 1)).toBeNull()
  expect(shiftLimit(narrow, 'high', -1)).toBeNull()
  expect(shiftLimit({ low: LOWEST_LIMIT, high: 62 }, 'low', -1)).toBeNull()
  expect(shiftLimit({ low: 60, high: HIGHEST_LIMIT }, 'high', 1)).toBeNull()
})

it('refuses anything that is not a usable range', () => {
  for (const value of [
    null, 4, [43, 62], {}, { low: 43 }, { low: '43', high: 62 }, { low: 43.5, high: 62 }, { low: 62, high: 43 },
    { low: 43, high: 43 + MIN_WIDTH - 1 }, { low: LOWEST_LIMIT - 1, high: 62 }, { low: 60, high: HIGHEST_LIMIT + 1 },
    { low: NaN, high: 62 },
  ]) {
    expect(isVocalRange(value)).toBe(false)
  }
})
