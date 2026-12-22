// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/** Every text of the singing exercise. */
import { getDegree } from '../core/degree'
import { getInterval, type Direction, type IntervalId } from '../core/interval'
import { formatNote, type Notation } from '../core/note'
import type { SingingItem } from './items'
import type { SingingQuestion } from './question'
import type { Assessment } from './select'
import type { SingingPhase } from './session'
import type { SingingMode } from './storage'

export const TITLE = 'Chanter avant de vérifier'
/** On the home screen. */
export const DESCRIPTION = 'Entends la note dans ta tête, chante-la, puis écoute-la.'

export const MODE_LABELS: Record<SingingMode, string> = { degrees: 'Degrés sur bourdon', intervals: 'Intervalles' }
export const ASSESSMENT_LABELS: Record<Assessment, string> = { right: 'Juste', near: 'Presque', again: 'À retravailler' }

const WAYS: Record<Direction, string> = { asc: 'montant', desc: 'descendant' }

function intervalName(interval: IntervalId, direction: Direction, article: boolean): string {
  if (interval === '4A') return `${article ? 'le ' : ''}triton ${WAYS[direction]}`
  const { name } = getInterval(interval)
  return `${article ? (name.startsWith('o') ? 'l’' : 'la ') : ''}${name} ${WAYS[direction]}e`
}

/** "Chante la quinte juste montante", "Chante le degré ♭3" */
export const instruction = (item: SingingItem) =>
  item.kind === 'interval'
    ? `Chante ${intervalName(item.interval, item.direction, true)}`
    : `Chante le degré ${getDegree(item.degree).label}`

/** "Quinte juste montante", "Degré ♭3 en mineur" */
export function itemLabel(item: SingingItem): string {
  if (item.kind === 'degree') return `Degré ${getDegree(item.degree).label} en ${item.scale === 'major' ? 'majeur' : 'mineur'}`
  const name = intervalName(item.interval, item.direction, false)
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** The answer, never to be shown before the check. */
export function reveal({ item, reference, target }: SingingQuestion, notation: Notation): string {
  const name = formatNote(target, notation, { withOctave: true })
  return item.kind === 'interval'
    ? `De ${formatNote(reference, notation, { withOctave: true })} à ${name}`
    : `Le degré ${getDegree(item.degree).label}, c’est ${name}`
}

export const INSTALL_TITLE = 'Installe-toi dans la tonalité'

export function phaseText(phase: Exclude<SingingPhase, 'checked'>, mode: SingingMode): string {
  switch (phase) {
    case 'install':
      return 'Écoute, sans chanter.'
    case 'reference':
      return mode === 'degrees' ? 'Écoute la tonique.' : 'Écoute la note de départ.'
    case 'imagine':
      return 'Entends-la dans ta tête.'
    case 'sing':
      return 'Chante-la.'
  }
}

export const OTHER_OCTAVE = 'Une autre octave convient aussi.'
export const CHECK_HINT = 'Tiens ta note pendant que tu appuies sur «\u00a0Vérifier\u00a0». Libère une oreille du casque pour t’entendre.'
export const PRACTICE_ONLY = 'Pour t’entraîner : seul ton premier essai est noté.'
export const DAILY_ADVICE = '5 à 8 questions par jour suffisent.'
export const NOT_A_SCORE = 'C’est ton ressenti, pas un score.'
/** From this many questions on, stopping is suggested. */
export const ENOUGH = 8
