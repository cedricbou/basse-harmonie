// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
export interface ProgressBarProps {
  value: number
  max: number
  /** Spoken name, e.g. "Session du jour". */
  label: string
}

/** A string stretched over one fret per question. */
export function ProgressBar({ value, max, label }: ProgressBarProps) {
  const done = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${value} sur ${max}`}
        className="relative h-4 flex-1"
      >
        <div className="absolute inset-0 flex justify-between">
          {Array.from({ length: max + 1 }, (_, i) => (
            <span key={i} className="w-px bg-line-strong/60" />
          ))}
        </div>
        <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-line-strong" />
        <div
          className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-accent transition-[width] duration-300"
          style={{ width: `${done * 100}%` }}
        />
      </div>
      <span aria-hidden="true" className="text-sm tabular-nums text-muted">
        {value} / {max}
      </span>
    </div>
  )
}
