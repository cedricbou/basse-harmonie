// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { ReactNode } from 'react'

function Icon({ children, className = 'size-5' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

/** Path data on a 20 x 20 grid, shared with the fretboard markers. */
export const CHECK_PATH = 'M4 10.5 8.2 15 16 5.5'
export const CROSS_PATH = 'M5 5 15 15M15 5 5 15'

export const CheckIcon = ({ className }: { className?: string }) => (
  <Icon className={className}><path d={CHECK_PATH} /></Icon>
)
export const CrossIcon = ({ className }: { className?: string }) => (
  <Icon className={className}><path d={CROSS_PATH} /></Icon>
)
export const ReplayIcon = ({ className }: { className?: string }) => (
  <Icon className={className}><path d="M4.2 7.2A6.8 6.8 0 1 1 3.4 12M4 3v4.4h4.4" /></Icon>
)
export const ArrowIcon = ({ className }: { className?: string }) => (
  <Icon className={className}><path d="M3.5 10h13M11.5 5l5 5-5 5" /></Icon>
)
