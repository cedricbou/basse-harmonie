// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, test } from 'vitest'
import { BOARD_WIDTH, CELLS, moveOnBoard, scrollToFrets } from './fretboardLayout'

test('13 contiguous cells, all at least 44 wide', () => {
  expect(CELLS).toHaveLength(13)
  CELLS.forEach((cell, i) => {
    expect(cell.width).toBeGreaterThanOrEqual(44)
    if (i > 0) expect(cell.left).toBeCloseTo(CELLS[i - 1]!.left + CELLS[i - 1]!.width)
  })
})

test('arrow keys move by one and stop at the edges', () => {
  expect(moveOnBoard({ string: 3, fret: 5 }, 'ArrowUp')).toEqual({ string: 2, fret: 5 })
  expect(moveOnBoard({ string: 1, fret: 0 }, 'ArrowUp')).toEqual({ string: 1, fret: 0 })
  expect(moveOnBoard({ string: 1, fret: 0 }, 'ArrowLeft')).toEqual({ string: 1, fret: 0 })
  expect(moveOnBoard({ string: 5, fret: 12 }, 'ArrowDown')).toEqual({ string: 5, fret: 12 })
  expect(moveOnBoard({ string: 5, fret: 12 }, 'ArrowRight')).toEqual({ string: 5, fret: 12 })
  expect(moveOnBoard({ string: 2, fret: 4 }, 'End')).toEqual({ string: 2, fret: 12 })
  expect(moveOnBoard({ string: 2, fret: 4 }, 'a')).toBeNull()
})

test('scroll keeps the requested fret in view, within bounds', () => {
  for (let fret = 0; fret <= 12; fret++) {
    const offset = scrollToFrets([fret], 300)
    const { left, width } = CELLS[fret]!
    expect(offset).toBeGreaterThanOrEqual(0)
    expect(offset).toBeLessThanOrEqual(BOARD_WIDTH - 300)
    expect(left).toBeGreaterThanOrEqual(offset)
    expect(left + width).toBeLessThanOrEqual(offset + 300)
  }
  expect(scrollToFrets([12], 2000)).toBe(0)
  expect(scrollToFrets([], 300)).toBe(0)
})

test('scroll shows both frets when they fit, else the first one', () => {
  expect(scrollToFrets([3, 6], 300)).toBeLessThanOrEqual(CELLS[3]!.left)
  expect(scrollToFrets([0, 12], 300)).toBe(scrollToFrets([0], 300))
  expect(scrollToFrets([12, 0], 300)).toBe(scrollToFrets([12], 300))
})
