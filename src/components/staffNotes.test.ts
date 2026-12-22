// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { expect, test } from 'vitest'
import { n } from '../core/testUtils'
import { toStaffNotes } from './staffNotes'

test('shows sounding notes one octave higher, once', () => {
  expect(toStaffNotes([n('C2'), n('G3')]).map((s) => s.key)).toEqual(['c/3', 'g/4'])
  expect(toStaffNotes([n('B0')])[0]!.key).toBe('b/1')
})

test('always gives altered notes a sign, doubles included', () => {
  expect(toStaffNotes(['Ebb2', 'Eb2', 'F#2', 'F##2'].map(n)).map((s) => s.sign)).toEqual(['bb', 'b', '#', '##'])
})

test('natural sign only when the same letter is altered next to it', () => {
  expect(toStaffNotes([n('C2'), n('G2')]).map((s) => s.sign)).toEqual([null, null])
  expect(toStaffNotes([n('B1'), n('Bb2')]).map((s) => s.sign)).toEqual(['n', 'b'])
})
