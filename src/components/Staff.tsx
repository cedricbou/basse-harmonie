// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useEffect, useRef, useState } from 'react'
import type { Note } from '../core/note'
import { toStaffNotes, type StaffNote } from './staffNotes'

export interface StaffProps {
  /** Two notes at SOUNDING pitch, shown one after the other. */
  notes: readonly [Note, Note]
  className?: string
}

// VexFlow units (10 per staff space). The SVG then scales to its container.
// The height fits the whole range with any spelling, from A♯♯1 (= B1) to
// A♭♭4 (= G4) as written, so it is the same for every question.
const WIDTH = 220
const HEIGHT = 136
const STAVE_TOP = 54

async function drawStaff(notes: readonly StaffNote[]): Promise<SVGSVGElement> {
  // Loaded on demand: the music font alone weighs over 300 kB.
  const { Accidental, Formatter, Renderer, Stave, StaveNote, Voice } = await import('vexflow/bravura')
  // Glyph widths are measured at layout time, so the font must be there first.
  await document.fonts.load('30pt Bravura')

  const host = document.createElement('div')
  const renderer = new Renderer(host, Renderer.Backends.SVG)
  renderer.resize(WIDTH, HEIGHT)
  const context = renderer.getContext()
  context.setFillStyle('currentColor')
  context.setStrokeStyle('currentColor')

  const stave = new Stave(2, STAVE_TOP, WIDTH - 4, { spaceAboveStaffLn: 0, leftBar: false })
  stave.addClef('bass').setContext(context)
  stave.setStyle({ fillStyle: 'currentColor', strokeStyle: 'currentColor' })
  // Some air between the clef and the first accidental.
  stave.setNoteStartX(stave.getNoteStartX() + 12)
  stave.draw()

  const staveNotes = notes.map(({ key, sign }) => {
    const staveNote = new StaveNote({ clef: 'bass', keys: [key], duration: 'w' })
    if (sign) staveNote.addModifier(new Accidental(sign), 0)
    staveNote.setStyle({ fillStyle: 'currentColor', strokeStyle: 'currentColor' })
    staveNote.setLedgerLineStyle({ fillStyle: 'currentColor', strokeStyle: 'currentColor', lineWidth: 1.4 })
    return staveNote
  })
  const voice = new Voice({ numBeats: notes.length * 4, beatValue: 4 }).addTickables(staveNotes)
  new Formatter().joinVoices([voice]).formatToStave([voice], stave)
  voice.draw(context, stave)

  const svg = host.querySelector('svg')!
  svg.removeAttribute('width')
  svg.removeAttribute('height')
  svg.setAttribute('style', 'display:block;width:100%;height:auto')
  return svg
}

export function Staff({ notes, className = '' }: StaffProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  // Callers may pass a new array on every render: compare by content.
  const drawing = JSON.stringify(toStaffNotes(notes))

  useEffect(() => {
    let cancelled = false
    const host = hostRef.current!
    drawStaff(JSON.parse(drawing) as StaffNote[]).then(
      (content) => {
        if (cancelled) return
        host.replaceChildren(content)
        setFailed(false)
      },
      (error: unknown) => {
        if (cancelled) return
        console.error(error)
        setFailed(true)
      },
    )
    return () => {
      cancelled = true
      // Never leave the previous question's notes on screen.
      host.replaceChildren()
    }
  }, [drawing])

  return (
    <div className={`relative mx-auto w-full max-w-md text-ink ${className}`}>
      <div
        ref={hostRef}
        role="img"
        aria-label="Deux notes sur une portée en clé de fa"
        style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
      />
      {failed && (
        <p role="alert" className="absolute inset-0 grid place-items-center text-center">
          La portée n’a pas pu s’afficher. Recharge la page.
        </p>
      )}
    </div>
  )
}
