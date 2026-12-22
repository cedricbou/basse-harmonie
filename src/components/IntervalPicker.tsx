// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { getInterval, type IntervalId } from '../core/interval'
import { CheckIcon, CrossIcon } from './icons'

export interface IntervalPickerProps {
  intervals: readonly IntervalId[]
  onSelect: (id: IntervalId) => void
  /** Set once answered: marks the buttons and stops further answers. */
  result?: { chosen: IntervalId; correct: IntervalId }
  disabled?: boolean
  /** What to write on each button, when it differs from the interval's own names. */
  describe?: (id: IntervalId) => { label: string; name: string }
}

export function IntervalPicker({
  intervals,
  onSelect,
  result,
  disabled = false,
  describe = getInterval,
}: IntervalPickerProps) {
  const columns = intervals.length <= 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3 sm:grid-cols-5'
  return (
    <div role="group" aria-label="Intervalles" className={`grid gap-2 ${columns}`}>
      {intervals.map((id) => {
        const { label, name } = describe(id)
        const isCorrect = result?.correct === id
        const isWrong = result?.chosen === id && !isCorrect
        const tone = isCorrect
          ? 'bg-ok-soft text-ok ring-2 ring-ok'
          : isWrong
            ? 'bg-bad-soft text-bad ring-2 ring-bad'
            : result || disabled
              ? 'bg-sunk text-muted'
              : 'bg-surface text-ink shadow-[inset_0_-2px_0_var(--line-strong)] hover:bg-accent-soft active:translate-y-px'
        return (
          <button
            key={id}
            type="button"
            disabled={disabled || result !== undefined}
            onClick={() => onSelect(id)}
            className={`relative flex min-h-16 flex-col items-center justify-center rounded-lg px-1 py-2 leading-tight transition-colors ${tone}`}
          >
            <span className="flex items-center gap-1 text-lg font-bold">
              {isCorrect && <CheckIcon className="size-4" />}
              {isWrong && <CrossIcon className="size-4" />}
              {label}
            </span>
            <span className="text-xs">{name}</span>
            {isCorrect && <span className="sr-only">, bonne réponse</span>}
            {isWrong && <span className="sr-only">, ta réponse, incorrecte</span>}
          </button>
        )
      })}
    </div>
  )
}
