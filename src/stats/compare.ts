// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
export interface Score {
  readonly right: number
  readonly total: number
}

export interface Comparison {
  /** Positive when `a` does better. */
  readonly z: number
  /** Two-sided. */
  readonly p: number
}

const EQUAL: Comparison = { z: 0, p: 1 }

/** Two-sided p-value of a standard normal score, within 2e-7 (Abramowitz and Stegun 7.1.26). */
export function pValue(z: number): number {
  const x = Math.abs(z) / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * x)
  const series = [0.254829592, -0.284496736, 1.421413741, -1.453152027, 1.061405429]
  return Math.min(1, series.reduceRight((sum, c) => (sum + c) * t, 0) * Math.exp(-x * x))
}

const compare = (z: number): Comparison => ({ z, p: pValue(z) })

/** Two-proportion z-test, pooled variance. */
export function compareRates(a: Score, b: Score): Comparison {
  if (a.total === 0 || b.total === 0) return EQUAL
  const pooled = (a.right + b.right) / (a.total + b.total)
  const variance = pooled * (1 - pooled) * (1 / a.total + 1 / b.total)
  if (variance === 0) return EQUAL
  return compare((a.right / a.total - b.right / b.total) / Math.sqrt(variance))
}

/**
 * Cochran-Mantel-Haenszel test, without continuity correction: compares a and
 * b within each stratum, then adds up. A difference that only comes from one
 * side getting easier strata disappears.
 */
export function compareWithin(strata: readonly (readonly [Score, Score])[]): Comparison {
  let excess = 0
  let variance = 0
  for (const [a, b] of strata) {
    const total = a.total + b.total
    if (a.total === 0 || b.total === 0) continue
    const right = a.right + b.right
    excess += a.right - (a.total * right) / total
    variance += (a.total * b.total * right * (total - right)) / (total * total * (total - 1))
  }
  return variance === 0 ? EQUAL : compare(excess / Math.sqrt(variance))
}
