// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { afterEach, describe, expect, it, test, vi } from 'vitest'
import { EXERCISES, questionsForCard, type Card } from '../exercises'
import { createRng } from '../session'
import { localDay, type KeyValueStorage } from '../stats'
import {
  BOX_DAYS,
  CARDS_KEY,
  cardKey,
  cardPool,
  cardStatus,
  dailyQuotas,
  dueCards,
  FREE_GAP,
  isDue,
  isFast,
  loadCards,
  pickFree,
  planDaily,
  resetCards,
  review,
  saveCards,
  type Cards,
  type CardState,
} from '.'

const TODAY = 20_000
const LEVELS = ['N1', 'N2', 'N3'] as const
const DIRECTIONS = ['asc', 'desc', 'mixed'] as const
const FAST = { correct: true, fast: true }
const SLOW = { correct: true, fast: false }
const WRONG = { correct: false, fast: false }

afterEach(() => void vi.unstubAllEnvs())

describe('review', () => {
  it('spaces fast right answers by 1, 3, 7, 16 then 35 days', () => {
    let state: CardState | undefined
    let today = TODAY
    for (const [i, days] of [...BOX_DAYS, 35].entries()) {
      state = review(state, FAST, today)
      expect(state).toEqual({ box: Math.min(i + 1, 5), due: today + days })
      today = state.due
    }
  })

  it('keeps the box after a slow answer, box 1 at least', () => {
    expect(review(undefined, SLOW, TODAY)).toEqual({ box: 1, due: TODAY + 1 })
    expect(review({ box: 0, due: TODAY }, SLOW, TODAY)).toEqual({ box: 1, due: TODAY + 1 })
    expect(review({ box: 3, due: TODAY - 2 }, SLOW, TODAY)).toEqual({ box: 3, due: TODAY + 7 })
  })

  it('goes back to box 0, due the same day, after any miss', () => {
    for (const state of [undefined, { box: 2, due: TODAY }, { box: 5, due: TODAY + 20 }]) {
      expect(review(state, WRONG, TODAY)).toEqual({ box: 0, due: TODAY })
    }
  })

  it('does not reward cramming', () => {
    const state = { box: 2, due: TODAY + 1 }
    expect(review(state, FAST, TODAY)).toBe(state)
    expect(review(state, SLOW, TODAY)).toBe(state)
  })

  it('names the states', () => {
    expect([undefined, 0, 3, 4, 5].map((box) => cardStatus(box === undefined ? box : { box, due: 0 }))).toEqual([
      'new', 'learning', 'learning', 'acquired', 'acquired',
    ])
  })

  it('is fast below the threshold only, never when unknown', () => {
    expect(isFast('spelling', 4999)).toBe(true)
    expect(isFast('spelling', 5000)).toBe(false)
    expect(isFast('fretboard', 5999)).toBe(true)
    expect(isFast('ear', 0)).toBe(true)
    expect(isFast('ear', null)).toBe(false)
  })

  it('recovers when the clock was once far ahead, not when travelling west', () => {
    expect(isDue({ box: 1, due: TODAY + 400 }, TODAY)).toBe(true)
    expect(isDue({ box: 1, due: TODAY + 2 }, TODAY)).toBe(false)
  })
})

test('localDay: consecutive over clock changes, from midnight to midnight', () => {
  vi.stubEnv('TZ', 'Europe/Paris')
  // 29 March 2026 lasts 23 hours, 25 October 25 hours.
  for (const [month, day] of [[2, 27], [9, 23]] as const) {
    const first = localDay(new Date(2026, month, day))
    for (let i = 0; i < 6; i++) {
      expect(localDay(new Date(2026, month, day + i, 0, 1))).toBe(first + i)
      expect(localDay(new Date(2026, month, day + i, 23, 59))).toBe(first + i)
    }
  }
})

describe('cards', () => {
  it('are unique, and always have a valid question', () => {
    for (const level of LEVELS) {
      for (const direction of DIRECTIONS) {
        const pool = cardPool(level, direction)
        expect(new Set(pool.map(cardKey)).size).toBe(pool.length)
        for (const card of pool) {
          const questions = questionsForCard(card)
          expect(questions.length).toBeGreaterThan(0)
          if (level === 'N3') continue
          for (const { target } of questions) expect(Math.abs(target.accidental)).toBeLessThan(2)
        }
      }
    }
  })

  it('are few by ear, with a single tritone', () => {
    expect(cardPool('N1', 'asc', ['ear']).map(cardKey)).toEqual(['ear/3m/asc', 'ear/3M/asc', 'ear/5J/asc', 'ear/8ve/asc'])
    expect(cardPool('N3', 'mixed', ['ear'])).toHaveLength(24)
  })

  it('have readable keys', () => {
    const keys = cardPool('N1', 'asc', ['spelling']).map(cardKey)
    expect(keys).toEqual(expect.arrayContaining(['spelling/3m/asc/C', 'spelling/3m/asc/Eb', 'spelling/3m/asc/F#']))
  })
})

describe('daily plan', () => {
  const base = { level: 'N2', direction: 'mixed', today: TODAY, ear: true } as const
  const plan = (options: Partial<Parameters<typeof planDaily>[0]> = {}, seed = 1) =>
    planDaily({ ...base, cards: {}, ...options }, createRng(seed))
  const mixOf = (cards: Cards, chosen: readonly Card[]) => {
    const states = chosen.map((card) => cards[cardKey(card)])
    return {
      due: states.filter((s) => isDue(s, TODAY)).length,
      fresh: states.filter((s) => !s).length,
      upkeep: states.filter((s) => s && !isDue(s, TODAY)).length,
    }
  }
  /** Puts `count` cards of each written exercise in a given state. */
  const known = (count: number, state: CardState, skip = 0): Cards =>
    Object.fromEntries(
      EXERCISES.filter(({ id }) => id !== 'ear').flatMap(({ id }) =>
        cardPool('N2', 'mixed', [id]).slice(skip, skip + count).map((card) => [cardKey(card), state]),
      ),
    )

  it('has 15 different cards, balanced, without lookalikes in a row', () => {
    for (const level of LEVELS) {
      for (const direction of DIRECTIONS) {
        for (const ear of [true, false]) {
          for (let seed = 0; seed < 25; seed++) {
            const cards = plan({ level, direction, ear, today: TODAY + seed }, seed)
            expect(new Set(cards.map(cardKey)).size).toBe(15)
            const counts = EXERCISES.map(({ id }) => cards.filter((c) => c.exercise === id).length)
            expect([...counts].sort()).toEqual(ear ? [3, 4, 4, 4] : [0, 5, 5, 5])
            if (!ear) expect(counts[3]).toBe(0)
            for (let i = 1; i < cards.length; i++) {
              const [a, b] = [cards[i - 1]!, cards[i]!]
              const same = a.interval === b.interval && a.direction === b.direction
              expect(same && (!a.start || !b.start || cardKey(a).split('/')[3] === cardKey(b).split('/')[3])).toBe(false)
            }
          }
        }
      }
    }
  })

  it('gives 3 questions to each exercise in turn', () => {
    const lighter = [0, 1, 2, 3].map((d) => [...dailyQuotas(TODAY + d, true)].find(([, count]) => count === 3)![0])
    expect(new Set(lighter).size).toBe(4)
  })

  it('starts with natural notes, over every interval', () => {
    const cards = plan({ ear: false })
    expect(cards.every((card) => card.start!.accidental === 0)).toBe(true)
    // 5 per exercise among 14 interval and direction pairs: no pair twice.
    for (const { id } of EXERCISES.slice(0, 3)) {
      const pairs = cards.filter((c) => c.exercise === id).map((c) => `${c.interval}${c.direction}`)
      expect(new Set(pairs).size).toBe(5)
    }
  })

  it('mixes 8 due, 4 new and 3 known cards', () => {
    const cards = { ...known(3, { box: 1, due: TODAY }), ...known(20, { box: 2, due: TODAY + 2 }, 3) }
    delete (cards as Record<string, CardState>)[Object.keys(cards)[0]!]
    expect(mixOf(cards, plan({ cards, ear: false }))).toEqual({ due: 8, fresh: 4, upkeep: 3 })
  })

  it('does not fill up with new cards when nothing is due', () => {
    const cards = known(20, { box: 2, due: TODAY + 2 })
    expect(mixOf(cards, plan({ cards, ear: false }))).toEqual({ due: 0, fresh: 4, upkeep: 11 })
  })

  it('gives room to a backlog, lowest boxes first', () => {
    const cards = { ...known(5, { box: 0, due: TODAY }), ...known(20, { box: 3, due: TODAY - 9 }, 5) }
    const chosen = plan({ cards, ear: false, today: TODAY })
    // A multiple of 5: the day a new card is let in despite the backlog.
    expect(mixOf(cards, chosen)).toEqual({ due: 14, fresh: 1, upkeep: 0 })
    expect(chosen.filter((card) => cards[cardKey(card)]?.box === 0)).toHaveLength(14)
    const other = plan({ cards, ear: false, today: TODAY + 1 })
    expect(other.every((card) => cards[cardKey(card)])).toBe(true)
  })

  it('counts due cards of the level and direction only', () => {
    const cards: Cards = {
      'staff/3m/asc/C': { box: 1, due: TODAY },
      'staff/3m/desc/C': { box: 1, due: TODAY },
      'staff/2m/asc/C': { box: 1, due: TODAY },
      'staff/5J/asc/C': { box: 1, due: TODAY + 1 },
      'ear/3m/asc': { box: 0, due: TODAY },
    }
    const selection = { cards, level: 'N1', direction: 'asc', today: TODAY } as const
    expect(dueCards(selection).map(cardKey)).toEqual(['staff/3m/asc/C', 'ear/3m/asc'])
    expect(dueCards(selection, ['staff'])).toHaveLength(1)
  })
})

describe('free practice', () => {
  /** Keys asked over `count` questions, for a player right `accuracy` of the time. */
  function practise(level: 'N1' | 'N3', exercise: Card['exercise'], count: number, accuracy = 1, cards: Cards = {}) {
    const rng = createRng(5)
    const asked: Card[] = []
    for (let i = 0; i < count; i++) {
      const card = pickFree({ cards, level, direction: 'asc', today: TODAY, exercise, recent: asked }, rng)
      asked.push(card)
      const key = cardKey(card)
      cards = { ...cards, [key]: review(cards[key], { correct: rng() < accuracy, fast: true }, TODAY) }
    }
    return asked.map(cardKey)
  }

  it('never repeats one of the last 5 cards, and stays varied', () => {
    const keys = practise('N1', 'staff', 300, 0.7)
    keys.forEach((key, i) => expect(keys.slice(Math.max(0, i - FREE_GAP), i)).not.toContain(key))
    expect(new Set(keys).size).toBeGreaterThan(40)
    expect(keys.every((key) => key.startsWith('staff/'))).toBe(true)
  })

  it('leaves two choices at least when there are only 4 cards', () => {
    const keys = practise('N1', 'ear', 200)
    expect(new Set(keys).size).toBe(4)
    const after = new Map<string, Set<string>>()
    keys.forEach((key, i) => {
      if (i < 2) return
      expect(keys.slice(i - 2, i)).not.toContain(key)
      const context = keys.slice(i - 2, i).join()
      after.set(context, (after.get(context) ?? new Set()).add(key))
    })
    expect([...after.values()].some((next) => next.size === 2)).toBe(true)
  })

  it('favours due cards', () => {
    const pool = cardPool('N1', 'asc', ['staff']).map(cardKey)
    const cards = Object.fromEntries(pool.map((key, i) => [key, { box: 1, due: i < 30 ? TODAY : TODAY + 1 }]))
    const due = practise('N1', 'staff', 30, 1, cards).filter((key) => cards[key]!.due === TODAY).length
    expect(due).toBeGreaterThan(15)
    expect(due).toBeLessThan(30)
  })
})

describe('storage', () => {
  function memoryStorage(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial))
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    }
  }
  const fail = () => {
    throw new Error('denied')
  }
  const cards: Cards = { 'spelling/3m/asc/Eb': { box: 2, due: TODAY }, 'ear/4A/desc': { box: 0, due: TODAY } }

  it('round-trips and resets', () => {
    const storage = memoryStorage()
    expect(loadCards(storage)).toEqual({})
    expect(saveCards(storage, cards)).toBe(true)
    expect(storage.getItem(CARDS_KEY)).toBe(
      '{"version":1,"cards":{"spelling/3m/asc/Eb":[2,20000],"ear/4A/desc":[0,20000]}}',
    )
    expect(loadCards(storage)).toEqual(cards)
    expect(resetCards(storage)).toEqual({})
    expect(loadCards(storage)).toEqual({})
  })

  it('stays under 50 kB with every card known', () => {
    const storage = memoryStorage()
    saveCards(storage, Object.fromEntries(cardPool('N3', 'mixed').map((c) => [cardKey(c), { box: 5, due: TODAY }])))
    expect(storage.getItem(CARDS_KEY)!.length).toBeLessThan(50_000)
  })

  it.each(['', '{', 'null', '[]', '{"version":9,"cards":{"ear/3m/asc":[1,1]}}', '{"version":1,"cards":[]}'])(
    'survives %j',
    (text) => expect(loadCards(memoryStorage({ [CARDS_KEY]: text }))).toEqual({}),
  )

  it('drops only the invalid cards', () => {
    const saved = {
      'spelling/3m/asc/Eb': [2, TODAY],
      'spelling/3m/asc/E#': [2, TODAY],
      'ear/5d/asc': [1, TODAY],
      'ear/4A/desc': [0, TODAY],
      'ear/3m/asc': [9, TODAY],
      'ear/3M/asc': [1, null],
      'ear/5J/asc': 'x',
    }
    expect(loadCards(memoryStorage({ [CARDS_KEY]: JSON.stringify({ version: 1, cards: saved }) }))).toEqual(cards)
  })

  it.each([null, { getItem: fail, setItem: fail, removeItem: fail } satisfies KeyValueStorage])(
    'works without storage',
    (storage) => {
      expect(loadCards(storage)).toEqual({})
      expect(saveCards(storage, cards)).toBe(false)
      expect(resetCards(storage)).toEqual({})
    },
  )
})
