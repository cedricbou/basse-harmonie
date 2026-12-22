// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, it } from 'vitest'
import { parseNote } from '../core/note'
import { ALL_ITEMS, itemOfKey } from './items'
import { instruction, itemLabel, reveal } from './wording'

const item = (key: string) => itemOfKey(key)!

it('asks in plain words, with a number for a degree', () => {
  expect(instruction(item('i:5J:asc'))).toBe('Chante la quinte juste montante')
  expect(instruction(item('i:8ve:desc'))).toBe('Chante l’octave juste descendante')
  expect(instruction(item('i:4A:asc'))).toBe('Chante le triton montant')
  expect(instruction(item('d:minor:b3'))).toBe('Chante le degré ♭3')
  for (const each of ALL_ITEMS) expect(instruction(each)).not.toMatch(/\b(Do|Ré|Mi|Fa|Sol|La|Si)\b/)
  expect(new Set(ALL_ITEMS.map(itemLabel)).size).toBe(ALL_ITEMS.length)
})

it('names the notes once checked', () => {
  const [reference, target] = [parseNote('C3')!, parseNote('G3')!]
  expect(reveal({ item: item('i:5J:asc'), reference, target }, 'solfege')).toBe('De Do3 à Sol3')
  expect(reveal({ item: item('d:major:5'), reference, target }, 'anglo')).toBe('Le degré 5, c’est G3')
})
