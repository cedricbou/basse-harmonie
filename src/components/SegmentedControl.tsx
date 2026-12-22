// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useId, type ReactNode } from 'react'

export interface SegmentedOption<T extends string | number> {
  value: T
  label: ReactNode
  /** Spoken name, when `label` is a symbol. */
  ariaLabel?: string
}

export interface SegmentedControlProps<T extends string | number> {
  label: string
  hideLabel?: boolean
  options: readonly SegmentedOption<T>[]
  /** null: nothing chosen yet. */
  value: T | null
  onChange: (value: T) => void
  disabled?: boolean
  className?: string
}

/** One choice out of a few, on a single strip. Native radios give the keyboard behaviour. */
export function SegmentedControl<T extends string | number>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
  disabled = false,
  className = '',
}: SegmentedControlProps<T>) {
  const name = useId()
  return (
    <fieldset className={`min-w-0 ${className}`} disabled={disabled}>
      <legend className={hideLabel ? 'sr-only' : 'mb-1.5 font-medium'}>{label}</legend>
      <div className="flex rounded-lg bg-sunk">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex min-h-12 min-w-0 flex-1 items-center justify-center rounded-lg px-1 text-center font-medium transition-colors has-checked:bg-accent has-checked:text-on-accent has-focus-visible:z-10 has-enabled:not-has-checked:hover:bg-line has-disabled:not-has-checked:text-muted"
          >
            <input
              type="radio"
              name={name}
              className="absolute inset-0 size-full cursor-[inherit] opacity-0"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              aria-label={option.ariaLabel}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
