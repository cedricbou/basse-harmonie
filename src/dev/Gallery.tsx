// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState, type ReactNode } from 'react'
import { Button } from '../components/Button'
import { Feedback } from '../components/Feedback'
import { Fretboard, type FretboardMarker } from '../components/Fretboard'
import { IntervalPicker } from '../components/IntervalPicker'
import { EMPTY_CHOICE, NotePicker } from '../components/NotePicker'
import { ProgressBar } from '../components/ProgressBar'
import { SegmentedControl } from '../components/SegmentedControl'
import { Staff } from '../components/Staff'
import type { Position } from '../core/fretboard'
import type { IntervalId } from '../core/interval'
import { LEVEL_INTERVALS } from '../core/levels'
import type { Notation, Note } from '../core/note'

const STAVES: readonly { id: string; caption: string; notes: readonly [Note, Note] }[] = [
  {
    id: 'extremes',
    caption: 'Écrit Si1 puis Sol4',
    notes: [{ letter: 'B', accidental: 0, octave: 0 }, { letter: 'G', accidental: 0, octave: 3 }],
  },
  {
    id: 'c2',
    caption: 'Son Do2 (écrit Do3) puis Mi♭2',
    notes: [{ letter: 'C', accidental: 0, octave: 2 }, { letter: 'E', accidental: -1, octave: 2 }],
  },
  {
    id: 'doubles',
    caption: 'Écrit Do♭♭2 puis Fa♯♯4',
    notes: [{ letter: 'C', accidental: -2, octave: 1 }, { letter: 'F', accidental: 2, octave: 3 }],
  },
  {
    id: 'spellings',
    caption: 'Écrit La♯♯1 puis La♭♭4',
    notes: [{ letter: 'A', accidental: 2, octave: 0 }, { letter: 'A', accidental: -2, octave: 3 }],
  },
]

const ANSWERED: readonly FretboardMarker[] = [
  { position: { string: 4, fret: 3 }, kind: 'start', label: 'Sol' },
  { position: { string: 3, fret: 4 }, kind: 'wrong', label: 'Ré♭' },
  { position: { string: 3, fret: 5 }, kind: 'target', label: 'Ré' },
]
const RIGHT: readonly FretboardMarker[] = [
  { position: { string: 5, fret: 0 }, kind: 'start' },
  { position: { string: 1, fret: 12 }, kind: 'correct' },
  { position: { string: 2, fret: 10 }, kind: 'wrong' },
  { position: { string: 1, fret: 0 }, kind: 'target' },
]

function Demo({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </section>
  )
}

/** Component demo, development only: open the dev server at #gallery. */
export default function Gallery() {
  const [notation, setNotation] = useState<Notation>('solfege')
  const [clicked, setClicked] = useState<Position | null>(null)
  const [start, setStart] = useState<Position>({ string: 4, fret: 8 })
  const [choice, setChoice] = useState(EMPTY_CHOICE)
  const [submitted, setSubmitted] = useState('')
  const [picked, setPicked] = useState<IntervalId>()
  const [step, setStep] = useState(6)

  return (
    <main className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-10 p-4 pb-16">
      <h1 className="text-2xl font-bold">Galerie des composants</h1>
      <SegmentedControl
        label="Notation"
        options={[{ value: 'solfege', label: 'Do Ré Mi' }, { value: 'anglo', label: 'C D E' }]}
        value={notation}
        onChange={setNotation}
        className="max-w-sm"
      />

      <Demo title="Manche">
        <Fretboard notation={notation} markers={[{ position: start, kind: 'start' }]} onSelect={setClicked} />
        <div className="flex flex-wrap items-center gap-4">
          <output data-testid="clicked">{clicked ? JSON.stringify(clicked) : 'Aucun clic'}</output>
          <Button
            variant="secondary"
            onClick={() => setStart((p) => ({ ...p, fret: (p.fret + 5) % 13 }))}
          >
            Autre départ
          </Button>
        </div>
        <Fretboard notation={notation} markers={ANSWERED} disabled />
        <Fretboard notation={notation} markers={RIGHT} disabled />
      </Demo>

      <Demo title="Portée">
        <div className="grid gap-6 sm:grid-cols-2">
          {STAVES.map(({ id, caption, notes }) => (
            <figure key={id} data-testid={`staff-${id}`}>
              <Staff notes={notes} />
              <figcaption className="text-center text-sm text-muted">{caption}</figcaption>
            </figure>
          ))}
        </div>
      </Demo>

      <Demo title="Choix de la note">
        <div className="grid gap-8 sm:grid-cols-2">
          <NotePicker
            notation={notation}
            value={choice}
            onChange={setChoice}
            onSubmit={(v) => setSubmitted(JSON.stringify(v))}
          />
          <NotePicker
            notation={notation}
            value={{ letter: 'G', accidental: -2 }}
            onChange={() => {}}
            onSubmit={() => {}}
            disabled
          />
        </div>
        <output data-testid="submitted">{submitted}</output>
      </Demo>

      <Demo title="Choix de l’intervalle">
        <IntervalPicker
          intervals={LEVEL_INTERVALS.N1}
          onSelect={setPicked}
          result={picked && { chosen: picked, correct: '5J' }}
        />
        <IntervalPicker
          intervals={LEVEL_INTERVALS.N3}
          onSelect={() => {}}
          result={{ chosen: '4A', correct: '5d' }}
        />
        <IntervalPicker intervals={LEVEL_INTERVALS.N3} onSelect={() => {}} />
      </Demo>

      <Demo title="Résultat et progression">
        <ProgressBar value={step} max={15} label="Session du jour" />
        <Feedback correct onReplay={() => {}} onNext={() => setStep((s) => (s + 1) % 16)}>
          Sol + quinte juste = Ré
        </Feedback>
        <Feedback correct={false} onReplay={() => {}} onNext={() => {}}>
          Do + tierce mineure = Mi♭, et non Ré♯.
        </Feedback>
        <div className="flex flex-wrap gap-3">
          <Button>Commencer</Button>
          <Button variant="secondary">Réglages</Button>
          <Button variant="ghost">Quitter</Button>
          <Button disabled>Indisponible</Button>
        </div>
      </Demo>
    </main>
  )
}
