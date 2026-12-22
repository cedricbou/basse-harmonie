// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/** The part of the Web Storage API we need. Any method may throw. */
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** Null when unavailable: merely reading `localStorage` can throw. */
export function browserStorage(): KeyValueStorage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** Parsed JSON object, or null if missing, corrupt or unreadable. */
export function readObject(
  storage: KeyValueStorage | null,
  key: string,
): Record<string, unknown> | null {
  try {
    return asObject(JSON.parse(storage?.getItem(key) ?? 'null'))
  } catch {
    return null
  }
}

/** Returns false if the value could not be saved. */
export function writeObject(storage: KeyValueStorage | null, key: string, value: object): boolean {
  if (!storage) return false
  try {
    storage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

/** Never throws. */
export function removeKey(storage: KeyValueStorage | null, key: string): void {
  try {
    storage?.removeItem(key)
  } catch {
    // Nothing more can be done.
  }
}

export function asObject(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}
