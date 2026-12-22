// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { FRET_COUNT, type Position, type StringNumber } from '../core/fretboard'

/** Units are CSS pixels at the smallest size: no cell goes under 44. */
export const ROW_HEIGHT = 46
export const OPEN_WIDTH = 50

/** Frets get narrower towards the body, less than on a real neck to stay tappable. */
const fretWidth = (fret: number) => 54 - ((fret - 1) * 10) / (FRET_COUNT - 1)

export interface Cell {
  readonly left: number
  readonly width: number
}

/** Cells of frets 0 (open strings, left of the nut) to 12. */
export const CELLS: readonly Cell[] = (() => {
  const cells: Cell[] = [{ left: 0, width: OPEN_WIDTH }]
  let left = OPEN_WIDTH
  for (let fret = 1; fret <= FRET_COUNT; fret++) {
    const width = fretWidth(fret)
    cells.push({ left, width })
    left += width
  }
  return cells
})()

export const BOARD_WIDTH = CELLS.reduce((sum, cell) => sum + cell.width, 0)

export const cellCenter = (fret: number) => CELLS[fret]!.left + CELLS[fret]!.width / 2
export const rowCenter = (string: StringNumber) => (string - 0.5) * ROW_HEIGHT

/** Next position for an arrow, Home or End key; null for any other key. */
export function moveOnBoard({ string, fret }: Position, key: string): Position | null {
  switch (key) {
    case 'ArrowLeft':
      return { string, fret: Math.max(fret - 1, 0) }
    case 'ArrowRight':
      return { string, fret: Math.min(fret + 1, FRET_COUNT) }
    case 'ArrowUp':
      return { string: Math.max(string - 1, 1) as StringNumber, fret }
    case 'ArrowDown':
      return { string: Math.min(string + 1, 5) as StringNumber, fret }
    case 'Home':
      return { string, fret: 0 }
    case 'End':
      return { string, fret: FRET_COUNT }
    default:
      return null
  }
}

/**
 * Scroll offset (board units) centring the given frets in a viewport of
 * `visible` units. Frets come by priority: one that would make the span too
 * wide is left out.
 */
export function scrollToFrets(frets: readonly number[], visible: number): number {
  let from = Infinity
  let to = -Infinity
  for (const fret of frets) {
    const { left, width } = CELLS[fret]!
    const nextFrom = Math.min(from, left)
    const nextTo = Math.max(to, left + width)
    if (from !== Infinity && nextTo - nextFrom > visible) continue
    from = nextFrom
    to = nextTo
  }
  if (from === Infinity) return 0
  return Math.min(Math.max((from + to - visible) / 2, 0), Math.max(BOARD_WIDTH - visible, 0))
}
