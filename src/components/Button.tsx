// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import type { ComponentProps } from 'react'

const VARIANTS = {
  primary: 'bg-accent text-on-accent enabled:hover:brightness-110',
  secondary: 'bg-surface text-ink ring-1 ring-inset ring-line-strong enabled:hover:bg-sunk',
  ghost: 'text-ink underline-offset-4 enabled:hover:underline',
}

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS
}

export function Button({ variant = 'primary', className = '', type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 py-2 font-semibold transition active:translate-y-px disabled:bg-sunk disabled:text-muted disabled:ring-0 ${VARIANTS[variant]} ${className}`}
      {...rest}
    />
  )
}
