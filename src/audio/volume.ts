// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/** 0 to 1; anything that is not a number is silence. */
export function clampVolume(volume: number): number {
  return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0
}

/** Squared, closer to perceived loudness than a linear gain. */
export function volumeToGain(volume: number): number {
  return volume * volume
}
