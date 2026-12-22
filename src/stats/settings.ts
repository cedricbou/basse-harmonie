// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { DIRECTION_LABELS, LEVEL_LABELS, type DirectionSetting, type LevelId } from '../core/levels'
import type { Notation } from '../core/note'
import { ALL_REGISTERS, UPPER_REGISTERS, type RegisterId } from '../core/register'
import { readObject, writeObject, type KeyValueStorage } from './storage'

export const SETTINGS_KEY = 'basse-harmonie:settings'
export const SETTINGS_VERSION = 1

export interface Settings {
  readonly level: LevelId
  readonly direction: DirectionSetting
  readonly notation: Notation
  readonly sound: boolean
  /** 0 to 1. */
  readonly volume: number
  /** Whether questions by ear go below A1, down to the low B string. */
  readonly lowNotes: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  level: 'N1',
  direction: 'asc',
  notation: 'solfege',
  sound: true,
  volume: 0.7,
  lowNotes: true,
}

/** Whether the ear exercise can be played. */
export function canHear({ sound, volume }: Settings): boolean {
  return sound && volume > 0
}

/** Registers of the questions by ear, unless a single one is practised. */
export function earRegisters({ lowNotes }: Settings): readonly RegisterId[] {
  return lowNotes ? ALL_REGISTERS : UPPER_REGISTERS
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

/** Never throws. Each invalid field falls back to its default. */
export function loadSettings(storage: KeyValueStorage | null): Settings {
  const raw = readObject(storage, SETTINGS_KEY)
  if (raw?.version !== SETTINGS_VERSION) return DEFAULT_SETTINGS
  const { level, direction, notation, sound, volume, lowNotes } = raw
  const defaults = DEFAULT_SETTINGS
  return {
    level: oneOf(level, Object.keys(LEVEL_LABELS) as LevelId[], defaults.level),
    direction: oneOf(
      direction,
      Object.keys(DIRECTION_LABELS) as DirectionSetting[],
      defaults.direction,
    ),
    notation: oneOf(notation, ['solfege', 'anglo'], defaults.notation),
    sound: typeof sound === 'boolean' ? sound : defaults.sound,
    volume:
      typeof volume === 'number' && volume >= 0 && volume <= 1 ? volume : defaults.volume,
    // Came with V3: absent from older data.
    lowNotes: typeof lowNotes === 'boolean' ? lowNotes : defaults.lowNotes,
  }
}

/** Never throws. Returns false if nothing was saved. */
export function saveSettings(storage: KeyValueStorage | null, settings: Settings): boolean {
  return writeObject(storage, SETTINGS_KEY, { ...settings, version: SETTINGS_VERSION })
}
