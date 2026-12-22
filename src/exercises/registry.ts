// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { Chapter, ExerciseId, ExerciseMeta } from './types'

/** To add a chapter: extend ExerciseId, then list its exercises here. */
export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'intervals',
    title: 'Les intervalles',
    exercises: [
      {
        id: 'spelling',
        title: 'Orthographe mentale',
        description: 'Trouve la note cible et son altération à partir d’une note et d’un intervalle.',
      },
      {
        id: 'staff',
        title: 'Lecture clé de fa',
        description: 'Identifie l’intervalle entre deux notes écrites sur la portée.',
      },
      {
        id: 'fretboard',
        title: 'GPS manche',
        description: 'Trouve la case cible sur le manche à partir de la note allumée.',
      },
      {
        id: 'ear',
        title: 'À l’oreille',
        description: 'Reconnais l’intervalle que tu entends.',
      },
    ],
  },
]

export const EXERCISES: readonly ExerciseMeta[] = CHAPTERS.flatMap((chapter) => chapter.exercises)

export function getExercise(id: ExerciseId): ExerciseMeta {
  const found = EXERCISES.find((exercise) => exercise.id === id)
  if (!found) throw new Error(`Unregistered exercise: ${id}`)
  return found
}
