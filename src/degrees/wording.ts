// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { degreeChoice, getDegree, SCALE_MODE_LABELS, TONICS, choiceLabel, type DegreeId, type ScaleMode } from '../core/degree'
import { LEVEL_LABELS, type LevelId } from '../core/levels'
import { formatNote, type Notation } from '../core/note'
import { KEYS_TO_PASS, PASS_SCORE, type Stage, type TonicId } from './keys'
import type { DegreeConfusion } from './results'
import { SERIES_LENGTH, type DegreeAnswer } from './series'

/** Every text of the functional ear. */
export const TITLE = 'Oreille fonctionnelle'
/** On the home screen. */
export const DESCRIPTION = 'Sur un bourdon, reconnais la couleur de chaque degré.'

export const LEVEL_HINTS: Record<ScaleMode, Record<LevelId, string>> = {
  major: { N1: '1, 3, 5 et 8', N2: 'Toute la gamme', N3: 'Les 12 notes' },
  minor: { N1: '1, ♭3, 5 et 8', N2: 'Toute la gamme', N3: 'Les 12 notes' },
}

/** Pictures of a colour, not rules. */
const COLOURS: Record<DegreeId, string> = {
  '1': 'Le repos : tout peut finir ici.',
  b2: 'Sombre et serré, collé au 1. Il y retombe.',
  '2': 'En suspens, à un pas du 1. Il y redescend volontiers.',
  b3: 'Voilé, tourné vers l’intérieur : c’est lui qui assombrit.',
  '3': 'Clair et chaleureux : c’est lui qui éclaire.',
  '4': 'Un peu en l’air, il tire vers 3.',
  '#4': 'Instable, à mi-chemin de l’octave. Il glisse vers 5.',
  '5': 'Solide et ouvert, le grand appui du 1.',
  b6: 'Lourd et plaintif, il pèse sur 5.',
  '6': 'Léger, il flotte sans se presser.',
  b7: 'Détendu, un peu blues. Il rejoint 8 sans se presser.',
  '7': 'Tendu, aimanté par 8.',
  '8': 'Le même repos que 1, une octave plus haut.',
}

export const colour = (mode: ScaleMode, id: DegreeId) =>
  id === '4' && mode === 'minor' ? 'Un peu en l’air, il se pose sur ♭3.' : COLOURS[id]

/** "Fa♯" */
export const tonicName = (mode: ScaleMode, tonic: TonicId, notation: Notation) =>
  formatNote({ ...TONICS[mode][tonic]!, octave: 2 }, notation)

/** "Fa♯ mineur" */
export const keyName = (mode: ScaleMode, tonic: TonicId, notation: Notation) =>
  `${tonicName(mode, tonic, notation)} ${SCALE_MODE_LABELS[mode].toLowerCase()}`

/** "niveau 1, majeur" */
export const stageName = ({ mode, level }: Stage) =>
  `${LEVEL_LABELS[level].toLowerCase()}, ${SCALE_MODE_LABELS[mode].toLowerCase()}`

const label = (id: DegreeId) => getDegree(id).label

/** "3 → 2 → 1" for the eye, "3, 2, 1" for a screen reader. */
export const spokenPath = (degrees: readonly DegreeId[]) => degrees.map((id) => getDegree(id).spoken).join(', ')

export const verdict = ({ asked }: DegreeAnswer, right: boolean) =>
  right ? `Oui, c’était ${label(asked)}` : `C’était ${label(asked)}`

export const givenAnswer = ({ chosen }: DegreeAnswer) => `Tu as répondu ${choiceLabel(chosen)}.`

/** "3 pris pour 5 : 2 fois" */
export const confusionText = ({ asked, chosen, count }: DegreeConfusion) =>
  `${choiceLabel(asked)} pris pour ${choiceLabel(chosen)}\u00a0: ${count}\u00a0fois`

/** On an answer button. */
export const choiceSpoken = (id: DegreeId) => (degreeChoice(id) === '1' ? '1 ou 8' : getDegree(id).spoken)

export const PASS_RULE = `Une tonalité est réussie à partir de ${PASS_SCORE} sur ${SERIES_LENGTH}. Un niveau, avec ${KEYS_TO_PASS} tonalités différentes.`

export const INNER_TONIC =
  'Pour aller plus loin : coupe le bourdon pendant les questions, et garde le 1 dans ta tête.'
