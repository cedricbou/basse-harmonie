// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { ArrowIcon, CheckIcon } from '../../components/icons'
import { SegmentedControl } from '../../components/SegmentedControl'
import type { Direction } from '../../core/interval'
import { DIRECTION_LABELS, LEVEL_LABELS } from '../../core/levels'
import {
  isPassed,
  LESSONS,
  nextStep,
  passedCount,
  QUIZ_LENGTH,
  stepKey,
  stepsOf,
  type Lesson,
  type LessonProgress,
  type LessonStep,
} from '../../lessons'
import { plural } from '../wording'

export interface LessonsScreenProps {
  progress: LessonProgress
  onChangeDirection: (direction: Direction) => void
  onOpen: (lesson: Lesson, step: LessonStep) => void
}

function StepButton({ step, best, passed, advised, onOpen }: {
  step: LessonStep
  best: number | undefined
  passed: boolean
  advised: boolean
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`flex w-full items-center gap-3 rounded-lg p-4 text-left ring-inset transition-colors hover:bg-accent-soft ${advised ? 'bg-accent-soft ring-2 ring-accent' : 'bg-surface ring-1 ring-line'}`}
    >
      <span className="flex-1">
        <span className="block font-semibold">{step.title}</span>
        {passed ? (
          <span className="flex items-center gap-1 text-sm font-semibold text-ok">
            <CheckIcon className="size-4" />
            Réussie, {best} sur {QUIZ_LENGTH}
          </span>
        ) : (
          (advised || best !== undefined) && (
            <span className="block text-sm text-muted">
              {[advised && 'Étape conseillée', best !== undefined && `Meilleur score : ${best} sur ${QUIZ_LENGTH}`]
                .filter(Boolean)
                .join('. ')}
            </span>
          )
        )}
      </span>
      <ArrowIcon className="size-5 text-accent" />
    </button>
  )
}

export function LessonsScreen({ progress, onChangeDirection, onOpen }: LessonsScreenProps) {
  const { direction, best } = progress
  return (
    <div className="mx-auto grid max-w-2xl gap-8">
      <h1 className="text-2xl font-bold">Leçons</h1>
      {LESSONS.map((lesson) => {
        const advised = nextStep(lesson, progress)
        return (
          <section key={lesson.id} className="grid gap-6">
            <div>
              <h2 className="text-xl font-bold">{lesson.title}</h2>
              <p className="text-muted">{lesson.description}</p>
            </div>
            <div>
              <SegmentedControl<Direction>
                label="Sens"
                options={(['asc', 'desc'] as const).map((value) => ({ value, label: DIRECTION_LABELS[value] }))}
                value={direction}
                onChange={onChangeDirection}
              />
              <p className="mt-2 text-sm text-muted">
                Commence par l’ascendant, puis refais les étapes en descendant.{' '}
                {plural(passedCount(lesson, progress), 'étape réussie', 'étapes réussies')} sur {stepsOf(lesson).length}{' '}
                dans ce sens.
              </p>
            </div>
            {lesson.parts.map(({ level, steps }) => (
              <section key={level}>
                <h3 className="font-bold">{LEVEL_LABELS[level]}</h3>
                <ul className="mt-2 grid gap-2">
                  {steps.map((step) => {
                    const key = stepKey(lesson.id, step.id, direction)
                    return (
                      <li key={step.id}>
                        <StepButton
                          step={step}
                          best={best[key]}
                          passed={isPassed(progress, key)}
                          advised={step === advised}
                          onOpen={() => onOpen(lesson, step)}
                        />
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </section>
        )
      })}
    </div>
  )
}
