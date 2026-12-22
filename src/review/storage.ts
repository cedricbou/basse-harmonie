// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { asObject, readObject, removeKey, writeObject, type KeyValueStorage } from '../stats/storage'
import { cardKey, cardPool } from './cards'
import { LAST_BOX, type Cards, type CardState } from './schedule'

export const CARDS_KEY = 'basse-harmonie:cards'
export const CARDS_VERSION = 1

/** Never throws. Unknown or invalid cards are dropped, the rest is kept. */
export function loadCards(storage: KeyValueStorage | null): Cards {
  const raw = readObject(storage, CARDS_KEY)
  const saved = raw?.version === CARDS_VERSION ? asObject(raw.cards) : null
  if (!saved) return {}
  const cards: Record<string, CardState> = {}
  for (const key of cardPool('N3', 'mixed').map(cardKey)) {
    const value = saved[key]
    if (!Array.isArray(value)) continue
    const [box, due] = value as unknown[]
    if (Number.isSafeInteger(box) && Number.isSafeInteger(due) && (box as number) >= 0 && (box as number) <= LAST_BOX) {
      cards[key] = { box: box as number, due: due as number }
    }
  }
  return cards
}

/** Never throws. Returns false if nothing was saved. Each card is stored as [box, due]. */
export function saveCards(storage: KeyValueStorage | null, cards: Cards): boolean {
  const compact = Object.fromEntries(Object.entries(cards).map(([key, { box, due }]) => [key, [box, due]]))
  return writeObject(storage, CARDS_KEY, { version: CARDS_VERSION, cards: compact })
}

export function resetCards(storage: KeyValueStorage | null): Cards {
  removeKey(storage, CARDS_KEY)
  return {}
}
