// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { ReactNode } from 'react'
import { Button } from './Button'
import { ArrowIcon, CheckIcon, CrossIcon, ReplayIcon } from './icons'

export interface FeedbackProps {
  correct: boolean
  /** Explanation under the verdict. */
  children?: ReactNode
  /** Discreet line under the explanation. */
  note?: string | null
  /** Left out when the sound is off: no dead button. */
  onReplay?: () => void
  onNext: () => void
  nextLabel?: string
  /** Moves focus to the next button on mount, so Enter carries on. */
  autoFocusNext?: boolean
}

export function Feedback({
  correct,
  children,
  note,
  onReplay,
  onNext,
  nextLabel = 'Suivante',
  autoFocusNext = false,
}: FeedbackProps) {
  return (
    <section className={`rounded-xl p-4 ${correct ? 'bg-ok-soft' : 'bg-bad-soft'}`}>
      <div role="status">
        <p className={`flex items-center gap-2 text-lg font-bold ${correct ? 'text-ok' : 'text-bad'}`}>
          {correct ? <CheckIcon className="size-6" /> : <CrossIcon className="size-6" />}
          {correct ? 'Bonne réponse' : 'Mauvaise réponse'}
        </p>
        {children != null && <div className="mt-1">{children}</div>}
        {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:flex">
        {onReplay && (
          <Button variant="secondary" className="px-3!" onClick={onReplay}>
            <ReplayIcon />
            Réécouter
          </Button>
        )}
        <Button className={`px-3! sm:min-w-40 ${onReplay ? '' : 'col-span-2'}`} onClick={onNext} autoFocus={autoFocusNext}>
          {nextLabel}
          <ArrowIcon />
        </Button>
      </div>
    </section>
  )
}
