// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useState } from 'react'
import type { BassSynth } from '../../../audio'
import { Button } from '../../../components/Button'
import { ReplayIcon } from '../../../components/icons'
import { droneNote, getDegree, installationPhrase, levelDegrees, resolution, SCALES, type DegreeId, type Tonic } from '../../../core/degree'
import { toMidi } from '../../../core/note'
import type { DegreesData } from '../../../degrees'
import { colour } from '../../../degrees/wording'
import type { Settings } from '../../../stats'
import { DroneButton } from '../../DroneControls'
import { noOrphans } from '../../wording'
import { DegreePath } from './parts'
import type { DegreePlayer } from './useDegreePath'

/** Hearing and singing each degree over the drone. */
export function Explore({ data, synth, player, tonic, settings }: {
  data: DegreesData
  synth: BassSynth
  player: DegreePlayer
  tonic: Tonic
  settings: Settings
}) {
  const drone = droneNote(tonic, settings.droneRegister)
  const { mode, level } = data
  // The whole scale, even at the first level: it is there to be explored.
  const degrees = level === 'N3' ? levelDegrees(mode, level) : SCALES[mode]
  const [chosen, setChosen] = useState<DegreeId>('1')
  const current = degrees.includes(chosen) ? chosen : '1'
  const back = resolution(mode, current)

  function install() {
    void synth.drone.start(toMidi(drone))
    void player.play('installation', drone, installationPhrase(mode))
  }

  return (
    <section aria-label="Explorer" className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Button className="px-3!" onClick={install}>Installer la tonalité</Button>
        <DroneButton synth={synth} tonic={tonic} settings={settings} className="px-3!" />
      </div>
      <div role="group" aria-label="Degrés" className={`grid gap-2 ${degrees.length > 8 ? 'grid-cols-5' : 'grid-cols-4'}`}>
        {degrees.map((id) => (
          <button
            key={id}
            type="button"
            aria-label={getDegree(id).spoken}
            aria-pressed={id === current}
            data-lit={player.heard === id || undefined}
            onClick={() => {
              setChosen(id)
              void player.play('degree', drone, [id])
            }}
            className={`min-h-14 rounded-lg px-1 font-bold transition-colors ${
              player.heard === id
                ? 'bg-accent text-on-accent'
                : 'bg-surface text-ink ring-1 ring-inset ring-line-strong hover:bg-accent-soft aria-pressed:bg-accent-soft aria-pressed:ring-2 aria-pressed:ring-accent'
            }`}
          >
            {getDegree(id).label}
          </button>
        ))}
      </div>
      <div className="grid gap-3 rounded-xl bg-surface p-4" data-testid="colour">
        <p><strong className="text-lg">{getDegree(current).label}</strong>&nbsp;: {noOrphans(colour(mode, current))}</p>
        {back.length > 1 && (
          <div className="grid gap-3">
            <DegreePath
              label="Résolution"
              degrees={back}
              step={player.path?.kind === 'resolution' ? player.step : null}
            />
            <Button variant="secondary" className="px-3!" onClick={() => void player.play('resolution', drone, back)}>
              <ReplayIcon />
              Résoudre
            </Button>
          </div>
        )}
      </div>
      <p className="text-sm text-muted">
        Écoute un degré, chante-le, puis suis-le jusqu’au repos. Ces images ne sont que des pistes : si tu en as de
        meilleures, garde les tiennes.
      </p>
    </section>
  )
}
