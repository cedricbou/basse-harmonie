// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { OPEN_STRINGS, STRING_NUMBERS, type Position, type StringNumber } from '../core/fretboard'
import { formatNote, type Notation } from '../core/note'
import {
  BOARD_WIDTH,
  cellCenter,
  CELLS,
  moveOnBoard,
  OPEN_WIDTH,
  ROW_HEIGHT,
  rowCenter,
  scrollToFrets,
} from './fretboardLayout'
import { CHECK_PATH, CROSS_PATH } from './icons'

export type MarkerKind = 'start' | 'correct' | 'wrong' | 'target'

export interface FretboardMarker {
  position: Position
  /** 'target' shows where the right answer was. */
  kind: MarkerKind
  /** Short text, e.g. a note name. */
  label?: string
}

export interface FretboardProps {
  markers?: readonly FretboardMarker[]
  onSelect?: (position: Position) => void
  disabled?: boolean
  /** Used for the string names. */
  notation: Notation
}

const NECK_HEIGHT = ROW_HEIGHT * STRING_NUMBERS.length
const NUMBERS_HEIGHT = 28
const INLAY_FRETS = [3, 5, 7, 9, 12]
const STRING_WIDTHS: Record<StringNumber, number> = { 1: 1.6, 2: 2.2, 3: 2.9, 4: 3.7, 5: 4.6 }

const MARKER_NAMES: Record<MarkerKind, string> = {
  start: 'note de départ',
  correct: 'bonne réponse',
  wrong: 'réponse incorrecte',
  target: 'position attendue',
}
/** Most important first, when they cannot all be scrolled into view. */
const SCROLL_PRIORITY: readonly MarkerKind[] = ['correct', 'start', 'target', 'wrong']

const samePosition = (a: Position, b: Position) => a.string === b.string && a.fret === b.fret

function Marker({ marker: { position, kind, label } }: { marker: FretboardMarker }) {
  const icon = kind === 'correct' ? CHECK_PATH : kind === 'wrong' ? CROSS_PATH : null
  const fill = {
    start: 'fill-mark-start',
    correct: 'fill-mark-ok',
    wrong: 'fill-mark-bad',
    target: 'fill-wood',
  }[kind]
  return (
    <g
      transform={`translate(${cellCenter(position.fret)} ${rowCenter(position.string)})`}
      className="pointer-events-none"
    >
      {kind === 'wrong' ? (
        <rect x="-18" y="-18" width="36" height="36" rx="6" className={`${fill} stroke-on-wood`} strokeWidth="2" />
      ) : (
        <circle r="19" className={`${fill} stroke-on-wood`} strokeWidth="2" />
      )}
      {kind === 'target' && (
        <circle r="17" className="fill-none stroke-mark-ok" strokeWidth="3" strokeDasharray="6 3.2" />
      )}
      {label ? (
        <text
          y={icon ? 1 : 5}
          textAnchor="middle"
          className={`text-[15px] font-bold ${kind === 'target' ? 'fill-bone' : 'fill-on-wood'}`}
        >
          {label}
        </text>
      ) : (
        !icon && <circle r="5" className={kind === 'target' ? 'fill-mark-ok' : 'fill-on-wood'} />
      )}
      {icon && (
        <path
          d={icon}
          transform={label ? 'translate(-5.5 3.5) scale(.55)' : 'translate(-10 -10)'}
          className="fill-none stroke-on-wood"
          strokeWidth={label ? 4 : 3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </g>
  )
}

export function Fretboard({ markers = [], onSelect, disabled = false, notation }: FretboardProps) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })
  const start = markers.find((marker) => marker.kind === 'start')?.position
  const interactive = onSelect !== undefined && !disabled

  // Roving tabindex: the only cell in the tab order. A new start resets it.
  const startKey = start ? `${start.string}-${start.fret}` : ''
  const [cursor, setCursor] = useState<{ startKey: string; position: Position } | null>(null)
  const active =
    cursor?.startKey === startKey ? cursor.position : (start ?? { string: 1 as const, fret: 0 })

  const fretsToShow = SCROLL_PRIORITY.flatMap((kind) =>
    markers.filter((marker) => marker.kind === kind).map((marker) => marker.position.fret),
  ).join()

  useEffect(() => {
    const scroller = scrollerRef.current!
    const updateEdges = () => {
      const { scrollLeft, scrollWidth, clientWidth } = scroller
      const next = { left: scrollLeft > 2, right: scrollLeft + clientWidth < scrollWidth - 2 }
      setEdges((old) => (old.left === next.left && old.right === next.right ? old : next))
    }
    updateEdges()
    scroller.addEventListener('scroll', updateEdges, { passive: true })
    const observer = new ResizeObserver(updateEdges)
    observer.observe(scroller)
    return () => {
      scroller.removeEventListener('scroll', updateEdges)
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!fretsToShow) return
    const scroller = scrollerRef.current!
    const scale = scroller.scrollWidth / BOARD_WIDTH
    const frets = fretsToShow.split(',').map(Number)
    const from = scroller.scrollLeft / scale
    const visible = scroller.clientWidth / scale
    const allVisible = frets.every((fret) => {
      const { left, width } = CELLS[fret]!
      return left >= from && left + width <= from + visible
    })
    // A lone start marker is centred; an answer only moves the neck if needed.
    if (allVisible && frets.length > 1) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    scroller.scrollTo({ left: scrollToFrets(frets, visible) * scale, behavior: reduced ? 'auto' : 'smooth' })
  }, [fretsToShow, startKey])

  function handleKeyDown(event: KeyboardEvent<SVGRectElement>, position: Position) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (interactive) onSelect(position)
      return
    }
    const next = moveOnBoard(position, event.key)
    if (!next) return
    event.preventDefault()
    setCursor({ startKey, position: next })
    const scroller = scrollerRef.current!
    scroller.querySelector<SVGRectElement>(`[data-cell="${next.string}-${next.fret}"]`)?.focus()
    // Browsers do not reliably scroll to a focused SVG child on their own.
    const scale = scroller.scrollWidth / BOARD_WIDTH
    const { left, width } = CELLS[next.fret]!
    const max = left * scale
    const min = (left + width) * scale - scroller.clientWidth
    scroller.scrollLeft = Math.min(Math.max(scroller.scrollLeft, min), max)
  }

  return (
    // contain-inline-size: the neck must scroll here, never widen a grid or flex parent.
    <div className="mx-auto flex w-full max-w-5xl contain-inline-size">
      <div
        aria-hidden="true"
        className="grid w-9 shrink-0 text-[15px] font-semibold"
        style={{ gridTemplateRows: `repeat(5, ${ROW_HEIGHT}fr) ${NUMBERS_HEIGHT}fr` }}
      >
        {STRING_NUMBERS.map((string) => (
          <span key={string} className="flex items-center">
            {formatNote(OPEN_STRINGS[string], notation)}
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <div ref={scrollerRef} className="overflow-x-auto overscroll-x-contain rounded-l-lg">
          <svg
            viewBox={`0 0 ${BOARD_WIDTH} ${NECK_HEIGHT + NUMBERS_HEIGHT}`}
            className="block h-auto w-full select-none"
            style={{ minWidth: BOARD_WIDTH }}
            role="group"
            aria-label="Manche de basse. Corde 1 : la plus aiguë, corde 5 : la plus grave."
          >
            <rect width={OPEN_WIDTH} height={NECK_HEIGHT} className="fill-headstock" />
            <rect x={OPEN_WIDTH} width={BOARD_WIDTH - OPEN_WIDTH} height={NECK_HEIGHT} className="fill-wood" />
            <g className="fill-none stroke-wood-grain" strokeWidth="1.5">
              {[9, 37, 58, 83, 104, 129, 150, 172, 199, 221].map((y, i) => (
                <path
                  key={y}
                  d={`M${OPEN_WIDTH} ${y}C${180 + i * 23} ${y - 5} ${300 + i * 17} ${y + 7} ${BOARD_WIDTH} ${y - 2}`}
                />
              ))}
            </g>

            {INLAY_FRETS.map((fret) =>
              (fret === 12 ? [1, 4] : [2.5]).map((row) => (
                <circle key={`${fret}-${row}`} cx={cellCenter(fret)} cy={row * ROW_HEIGHT} r="6.5" className="fill-bone opacity-80" />
              )),
            )}
            {CELLS.slice(1).map(({ left, width }, i) => (
              <rect key={i} x={left + width - 1.5} width="3" height={NECK_HEIGHT} className="fill-steel opacity-75" />
            ))}
            <rect x={OPEN_WIDTH - 3} width="7" height={NECK_HEIGHT} className="fill-bone" />

            {STRING_NUMBERS.map((string) => {
              const y = rowCenter(string)
              const thickness = STRING_WIDTHS[string]
              return (
                <g key={string}>
                  <rect y={y + thickness / 2} width={BOARD_WIDTH} height="2" className="fill-black/35" />
                  <rect y={y - thickness / 2} width={BOARD_WIDTH} height={thickness} className="fill-steel" />
                </g>
              )
            })}

            {CELLS.map((_, fret) => (
              <text
                key={fret}
                x={cellCenter(fret)}
                y={NECK_HEIGHT + 20}
                textAnchor="middle"
                aria-hidden="true"
                className={`text-[14px] ${INLAY_FRETS.includes(fret) ? 'fill-ink font-bold' : 'fill-muted'}`}
              >
                {fret}
              </text>
            ))}

            {markers.map((marker) => (
              <Marker
                key={`${marker.kind}-${marker.position.string}-${marker.position.fret}`}
                marker={marker}
              />
            ))}

            {STRING_NUMBERS.map((string) =>
              CELLS.map(({ left, width }, fret) => {
                const position: Position = { string, fret }
                const names = markers
                  .filter((marker) => samePosition(marker.position, position))
                  .map((marker) => `, ${MARKER_NAMES[marker.kind]}`)
                return (
                  <rect
                    key={`${string}-${fret}`}
                    data-cell={`${string}-${fret}`}
                    x={left}
                    y={(string - 1) * ROW_HEIGHT}
                    width={width}
                    height={ROW_HEIGHT}
                    rx="5"
                    role="button"
                    tabIndex={samePosition(active, position) ? 0 : -1}
                    aria-label={`Corde ${string}, ${fret === 0 ? 'à vide' : `case ${fret}`}${names.join('')}`}
                    aria-disabled={!interactive}
                    onClick={() => {
                      setCursor({ startKey, position })
                      if (interactive) onSelect(position)
                    }}
                    onKeyDown={(event) => handleKeyDown(event, position)}
                    className={`fill-transparent stroke-transparent outline-none focus-visible:stroke-white ${interactive ? 'cursor-pointer hover:fill-white/15 active:fill-white/30' : ''}`}
                    strokeWidth="3"
                  />
                )
              }),
            )}
          </svg>
        </div>
        {(['left', 'right'] as const).map((side) => (
          <div
            key={side}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 w-5 from-black/45 to-transparent transition-opacity ${side === 'left' ? 'left-0 bg-linear-to-r' : 'right-0 bg-linear-to-l'} ${edges[side] ? 'opacity-100' : 'opacity-0'}`}
            style={{ bottom: `${(NUMBERS_HEIGHT / (NECK_HEIGHT + NUMBERS_HEIGHT)) * 100}%` }}
          />
        ))}
      </div>
    </div>
  )
}
