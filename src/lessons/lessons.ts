// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { earChoices } from '../exercises'
import type { Lesson, LessonStep } from './types'

const MID = ['mid'] as const
const WIDE = ['mid', 'high'] as const
const LOW = ['low'] as const

/** To add a lesson or a step: list it here, the screens follow. */
export const LESSONS: readonly Lesson[] = [
  {
    kind: 'intervals-by-ear',
    id: 'ear-intervals',
    title: 'Reconnaître les intervalles à l’oreille',
    description: 'Des étapes d’environ 3 minutes : tu découvres, tu compares, puis un quiz de 10 questions.',
    parts: [
      {
        level: 'N1',
        steps: [
          { id: 'n1-5-8', title: 'Quinte et octave', intervals: ['5J', '8ve'], registers: MID },
          { id: 'n1-3', title: 'Tierce mineure et tierce majeure', intervals: ['3m', '3M'], registers: MID },
          { id: 'n1-all', title: 'Les quatre ensemble', intervals: earChoices('N1'), registers: WIDE },
          { id: 'n1-low', title: 'Les quatre dans le grave', intervals: earChoices('N1'), registers: LOW },
        ],
      },
      {
        level: 'N2',
        steps: [
          { id: 'n2-4-5', title: 'Quarte et quinte', intervals: ['4J', '5J'], registers: MID },
          { id: 'n2-7', title: 'Septième mineure et septième majeure', intervals: ['7m', '7M'], registers: MID },
          { id: 'n2-7-8', title: 'Septième majeure et octave', intervals: ['7M', '8ve'], registers: MID },
          { id: 'n2-all', title: 'Les sept ensemble', intervals: earChoices('N2'), registers: WIDE },
          { id: 'n2-low', title: 'Les sept dans le grave', intervals: earChoices('N2'), registers: LOW },
        ],
      },
      {
        level: 'N3',
        steps: [
          { id: 'n3-2', title: 'Seconde mineure et seconde majeure', intervals: ['2m', '2M'], registers: MID },
          { id: 'n3-6', title: 'Sixte mineure et sixte majeure', intervals: ['6m', '6M'], registers: MID },
          { id: 'n3-tritone', title: 'Triton, quarte et quinte', intervals: ['4J', '4A', '5J'], registers: MID },
          { id: 'n3-all', title: 'Tous les intervalles', intervals: earChoices('N3'), registers: WIDE },
          { id: 'n3-low', title: 'Tous dans le grave', intervals: earChoices('N3'), registers: LOW },
        ],
      },
    ],
  },
]

export const getLesson = (id: string): Lesson | undefined => LESSONS.find((lesson) => lesson.id === id)

/** Steps of a lesson, in the order advised. */
export const stepsOf = (lesson: Lesson): readonly LessonStep[] => lesson.parts.flatMap(({ steps }) => steps)
