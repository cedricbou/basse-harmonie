// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/**
 * Plays the production build in a real browser.
 *   npm run smoke                      builds, then serves dist/ under /basse-harmonie/
 *   npm run smoke -- <url> [commit]    tests a site already online, and its version
 *
 * The right answers are worked out here from what is shown and heard, without
 * the app's own code: a mistake in the engine cannot hide itself.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripVTControlCharacters } from 'node:util'
import { giveUpAfter, openBrowser, type Any } from './browser.ts'

const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const BASE = '/basse-harmonie/'
const [liveUrl, commit] = process.argv.slice(2)

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

// --- Server: the build under the same path as GitHub Pages, and a sandboxed frame around the app.

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}

const server = createServer((request, response) => {
  const { pathname } = new URL(request.url!, 'http://localhost')
  if (pathname === '/frame.html') {
    response.setHeader('content-type', TYPES['.html']!)
    return response.end(`<iframe sandbox="allow-scripts" style="width:360px;height:740px;border:0" src="${appUrl}"></iframe>`)
  }
  const file = join(DIST, pathname.slice(BASE.length) || 'index.html')
  if (!pathname.startsWith(BASE) || !file.startsWith(DIST) || !existsSync(file)) {
    response.statusCode = 404
    return response.end()
  }
  response.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream')
  // As GitHub Pages does. A sandboxed frame has no origin: it needs it to load the scripts.
  response.setHeader('access-control-allow-origin', '*')
  response.end(readFileSync(file))
})

// --- Music theory, written afresh on purpose.

const LETTERS = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si']
const NATURAL = [0, 2, 4, 5, 7, 9, 11]
const ACCIDENTALS = ['double bémol', 'bémol', 'bécarre', 'dièse', 'double dièse']
/** Name → [letters apart, semitones]. */
const INTERVALS: Record<string, readonly [number, number]> = {
  'seconde mineure': [1, 1],
  'seconde majeure': [1, 2],
  'tierce mineure': [2, 3],
  'tierce majeure': [2, 4],
  'quarte juste': [3, 5],
  'quarte augmentée': [3, 6],
  'quinte diminuée': [4, 6],
  'quinte juste': [4, 7],
  'sixte mineure': [5, 8],
  'sixte majeure': [5, 9],
  'septième mineure': [6, 10],
  'septième majeure': [6, 11],
  'octave juste': [7, 12],
}
/** By ear, the two spellings of six semitones are a single choice. */
const heardName = (semitones: number) =>
  semitones === 6 ? 'triton' : Object.keys(INTERVALS).find((name) => INTERVALS[name]![1] === semitones)!
/** MIDI number of each open string, 1 (G) to 5 (low B). */
const OPEN = [0, 43, 38, 33, 28, 23]
const mod = (value: number, by: number) => ((value % by) + by) % by

/** `step`: position on the staff, C0 = 0. */
interface Written {
  readonly step: number
  readonly accidental: number
}
const pitch = ({ step, accidental }: Written) => 12 * (Math.floor(step / 7) + 1) + NATURAL[mod(step, 7)]! + accidental

// --- Browser

const allowed = (url: string) =>
  /^(data|blob|about):/.test(url) || [appUrl, frameUrl].some((ours) => url.startsWith(new URL(ours).origin + '/'))

interface Visit {
  readonly page: Any
  readonly context: Any
}

/** Opens a phone-sized page, runs the test, then checks that nothing complained nor left the site. */
async function visit(test: (visit: Visit) => Promise<void>, options: { init?: () => void } = {}) {
  const complaints: string[] = []
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'fr-FR' })
  context.setDefaultTimeout(8000)
  try {
    // Every note asked of the audio engine, as [frequency, start time].
    await context.addInitScript(() => {
      const heard: [number, number][] = ((globalThis as Any).heard = [])
      const start = OscillatorNode.prototype.start
      OscillatorNode.prototype.start = function (when = 0) {
        heard.push([this.frequency.value, when])
        start.call(this, when)
        sounding.add(this)
        this.addEventListener('ended', () => sounding.delete(this))
      }
      const sounding = new Set<OscillatorNode>()
      ;(globalThis as Any).sounding = () => sounding.size
    })
    if (options.init) await context.addInitScript(options.init)
    context.on('request', (request: Any) => {
      if (!allowed(request.url())) complaints.push(`requête externe : ${request.url()}`)
    })
    const page = await context.newPage()
    page.on('console', (message: Any) => {
      if (['error', 'warning'].includes(message.type())) complaints.push(`console : ${message.text()}`)
    })
    page.on('pageerror', (error: Error) => complaints.push(`exception : ${error.message}`))
    await test({ page, context })
    assert(complaints.length === 0, complaints.join('\n    '))
  } finally {
    await context.close()
  }
}

const button = (page: Any, name: string | RegExp) =>
  page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name })

/** Nothing sticks out at 360 px, and every control is big enough for a finger. */
async function checkLayout(page: Any, where: string) {
  const { extra, small } = await page.evaluate(() => ({
    extra: document.documentElement.scrollWidth - window.innerWidth,
    small: [...document.querySelectorAll('button, a[href], select, label:has(input)')]
      .filter((element) => {
        const { width, height } = element.getBoundingClientRect()
        return width > 0 && Math.min(width, height) < 43.5
      })
      .map((element) => element.textContent),
  }))
  assert(extra <= 0, `${where} : déborde de ${extra} px à 360 px`)
  assert(small.length === 0, `${where} : cibles de moins de 44 px : ${small.join(', ')}`)
}

const forget = (page: Any) => page.evaluate(() => void ((globalThis as Any).heard.length = 0))

/** Start and target of the interval played since `forget`, as MIDI numbers. */
async function heard(page: Any): Promise<[number, number]> {
  await page.waitForFunction(() => new Set((globalThis as Any).heard.map(([, when]: number[]) => when)).size >= 3)
  const notes: [number, number][] = await page.evaluate(() => (globalThis as Any).heard)
  const times = [...new Set(notes.map(([, when]) => when))].sort((a, b) => a - b)
  const at = (when: number) => [...new Set(notes.filter((note) => note[1] === when).map(([f]) => Math.round(69 + 12 * Math.log2(f / 440))))]
  const [first, second, both] = times.map(at) as [number[], number[], number[]]
  assert(first.length === 1 && second.length === 1, `notes entendues : ${JSON.stringify(times.map(at))}`)
  assert([...both].sort().join() === [first[0], second[0]].sort().join(), 'les deux notes ne finissent pas ensemble')
  return [first[0]!, second[0]!]
}

/** The two notes drawn, at written pitch, from the glyphs of the staff. */
async function readStaff(page: Any): Promise<[Written, Written]> {
  await page.locator('[role=img] svg').waitFor()
  const { texts, lines } = await page.locator('[role=img] svg').evaluate((svg: SVGElement) => ({
    texts: [...svg.querySelectorAll('text')].map((text) => ({
      code: text.textContent!.codePointAt(0)!,
      x: Number(text.getAttribute('x')),
      y: Number(text.getAttribute('y')),
    })),
    lines: [...svg.querySelectorAll('path')].map((path) => path.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number)),
  }))
  const staff = lines
    .filter((d: number[]) => d.length === 4 && d[1] === d[3] && d[2]! - d[0]! > 150)
    .map((d: number[]) => d[1]!)
    .sort((a: number, b: number) => a - b)
  const heads = texts.filter(({ code }: Any) => code === 0xe0a2).sort((a: Any, b: Any) => a.x - b.x)
  assert(staff.length === 5 && heads.length === 2, `portée : ${staff.length} lignes, ${heads.length} notes`)
  const signs: Record<number, number> = { 0xe260: -1, 0xe261: 0, 0xe262: 1, 0xe263: 2, 0xe264: -2 }
  return heads.map((head: Any, i: number) => {
    const sign = texts.find(({ code, x }: Any) => code in signs && x < head.x && x > (i === 0 ? 0 : heads[0].x))
    // The top line of the bass clef is A3, step 26; a step is 5 units.
    return { step: 26 - Math.round((head.y - staff[0]!) / 5), accidental: sign ? signs[sign.code]! : 0 }
  }) as [Written, Written]
}

type ExerciseTitle = 'Orthographe mentale' | 'Lecture clé de fa' | 'GPS manche' | 'À l’oreille'

/** Answers one question, rightly or not, and checks the verdict and the sound. */
async function answer(page: Any, exercise: ExerciseTitle, rightly: boolean) {
  // The app ignores a tap this close to the previous one.
  await page.waitForTimeout(330)
  const pick = async (name: string) => {
    const choices = page.getByRole('group', { name: 'Intervalles', exact: true }).getByRole('button')
    const names: string[] = (await choices.allInnerTexts()).map((text: string) => text.split('\n').at(-1)!)
    assert(names.includes(name), `« ${name} » n’est pas proposé : ${names.join(', ')}`)
    await choices.nth(names.findIndex((other) => (other === name) === rightly)).click()
  }
  let check: (start: number, target: number) => boolean

  if (exercise === 'À l’oreille') {
    await page.locator('[role=group][aria-label=Intervalles] button:enabled').first().waitFor()
    const [start, target] = await heard(page)
    await pick(heardName(Math.abs(target - start)))
    check = () => true
  } else if (exercise === 'Lecture clé de fa') {
    const written = await readStaff(page)
    const [start, target] = written.map(pitch) as [number, number]
    const letters = Math.abs(written[1].step - written[0].step)
    const semitones = Math.abs(target - start)
    const name = Object.keys(INTERVALS).find((id) => INTERVALS[id]!.join() === `${letters},${semitones}`)
    assert(name, `portée : intervalle inconnu (${letters} lettres, ${semitones} demi-tons)`)
    await pick(name)
    // The staff is written one octave above what the bass plays.
    check = (a, b) => a + 12 === start && b + 12 === target
  } else {
    const title: string = (await page.locator('h1').innerText()).replace(/\s+/g, ' ').trim()
    const [, letter, signs, interval, way] = /^(Do|Ré|Mi|Fa|Sol|La|Si)([♯♭]*),? (.+) (ascendante|descendante)$/.exec(title) ?? []
    assert(letter && interval && INTERVALS[interval], `question illisible : ${title}`)
    const sign = way === 'ascendante' ? 1 : -1
    const [letters, semitones] = INTERVALS[interval]
    const from: Written = {
      step: 28 + LETTERS.indexOf(letter),
      accidental: [...signs!].reduce((sum, char) => sum + (char === '♯' ? 1 : -1), 0),
    }
    check = (a, b) => mod(a - pitch(from), 12) === 0 && b - a === sign * semitones
    if (exercise === 'Orthographe mentale') {
      const step = from.step + sign * letters
      const accidental = pitch(from) + sign * semitones - pitch({ step, accidental: 0 })
      const chosen = mod(rightly ? step : step + 1, 7)
      await page.getByRole('radio', { name: LETTERS[chosen], exact: true }).check()
      await page.getByRole('radio', { name: ACCIDENTALS[accidental + 2], exact: true }).check()
      await button(page, 'Valider').click()
    } else {
      const midi = (cell: string) => {
        const [string, fret] = cell.split('-').map(Number) as [number, number]
        return OPEN[string]! + fret
      }
      const start = midi(await page.locator('[data-cell][aria-label*="note de départ"]').getAttribute('data-cell'))
      const cells: string[] = await page
        .locator('[data-cell]')
        .evaluateAll((all: HTMLElement[]) => all.map(({ dataset }) => dataset.cell))
      const cell = cells.find((id) => (midi(id) === start + sign * semitones) === rightly)
      assert(cell, `manche : aucune case pour ${title}`)
      await page.locator(`[data-cell="${cell}"]`).click()
    }
  }

  const verdict: string = await page.getByRole('status').innerText()
  const expected = rightly ? 'Bonne réponse' : 'Mauvaise réponse'
  assert(verdict.startsWith(expected), `« ${expected} » attendu, affiché : ${verdict.replace(/\s+/g, ' ')}`)
  const [start, target] = await heard(page)
  assert(check(start, target), `son différent de la question : MIDI ${start} puis ${target} (${verdict.replace(/\s+/g, ' ')})`)
}

async function next(page: Any) {
  await page.waitForTimeout(330)
  await forget(page)
  await button(page, /^(Suivante|Voir le bilan)$/).click()
}

const saved = (page: Any, key: string) =>
  page.evaluate((name: string) => JSON.parse(localStorage.getItem(`basse-harmonie:${name}`) ?? 'null'), key)

// --- Scenarios

async function exercises({ page }: Visit) {
  await page.goto(appUrl)
  await page.getByRole('radio', { name: 'Niveau 3' }).check()
  await page.getByRole('radio', { name: 'Mixte' }).check()
  await checkLayout(page, 'accueil')
  for (const exercise of ['Orthographe mentale', 'Lecture clé de fa', 'GPS manche', 'À l’oreille'] as const) {
    await button(page, new RegExp(`^${exercise}`)).click()
    for (const [i, rightly] of [true, false, true].entries()) {
      if (i > 0) await next(page)
      await answer(page, exercise, rightly)
      await checkLayout(page, exercise)
    }
    await button(page, 'Terminer').click()
    const score: string = await page.getByTestId('score').innerText()
    assert(score.startsWith('2'), `${exercise} : score affiché ${score}`)
    await checkLayout(page, 'bilan')
    await button(page, /^Retour/).click()
    await forget(page)
  }
  const tallies = Object.values((await saved(page, 'stats')).tallies) as { attempts: number; errors: number }[]
  const sum = (key: 'attempts' | 'errors') => tallies.reduce((total, tally) => total + tally[key], 0)
  assert(sum('attempts') === 12 && sum('errors') === 4, `statistiques : ${sum('attempts')} réponses, ${sum('errors')} erreurs`)
  assert((await saved(page, 'ear')).answers.length === 3, 'journal des réponses à l’oreille')
  for (const tab of ['Progrès', 'Leçons', 'Réglages']) {
    await button(page, tab).click()
    await checkLayout(page, tab)
  }
}

async function lesson({ page }: Visit) {
  await page.goto(appUrl)
  await button(page, 'Leçons').click()
  await button(page, /^Quinte et octave/).click()
  await button(page, 'Écouter').click()
  let [start, target] = await heard(page)
  assert(target - start === 7, `Découvrir : quinte attendue, ${target - start} demi-tons entendus`)
  await checkLayout(page, 'Découvrir')
  await page.getByRole('radio', { name: 'Comparer' }).check()
  await forget(page)
  await page.getByTestId('pair').getByRole('button').nth(1).click()
  ;[start, target] = await heard(page)
  assert(target - start === 12, `Comparer : octave attendue, ${target - start} demi-tons entendus`)
  await checkLayout(page, 'Comparer')
  await page.getByRole('radio', { name: 'Quiz' }).check()
  await forget(page)
  await button(page, 'Commencer le quiz').click()
  for (let i = 0; i < 10; i++) {
    await answer(page, 'À l’oreille', i !== 4)
    await next(page)
  }
  await page.getByText('Étape réussie').waitFor()
  await checkLayout(page, 'résultat du quiz')
  const { best } = await saved(page, 'lessons')
  assert(best['ear-intervals/n1-5-8/asc'] === 9, `progression enregistrée : ${JSON.stringify(best)}`)
  assert((await saved(page, 'stats')) === null && (await saved(page, 'cards')) === null, 'un quiz ne doit pas compter pour la révision')
}

/** The drone holds under the notes, and stops for good on leaving or hiding the page. */
async function drone({ page }: Visit) {
  for (const address of ['degres', 'chant']) {
    await page.goto(`${appUrl}#${address}`)
    await page.reload()
    await checkLayout(page, address)
    await forget(page)
    await button(page, 'Lancer le bourdon').click()
    const tonic = async () => {
      const notes: [number, number][] = await page.evaluate(() => (globalThis as Any).heard)
      return midiOf(Math.min(...notes.map(([f]) => f)))
    }
    const low = await tonic()
    assert(low >= 36 && low <= 47, `bourdon grave : MIDI ${low}`)
    await forget(page)
    await page.getByRole('group', { name: 'Hauteur du bourdon' }).getByRole('radio', { name: 'Médium' }).check()
    await page.waitForFunction(() => (globalThis as Any).heard.length > 0)
    assert((await tonic()) === low + 12, 'le bourdon ne change pas d’octave')
    await button(page, 'Arrêter le bourdon').waitFor()
    // As if the page were hidden.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      delete (document as Any).visibilityState
    })
    await button(page, 'Lancer le bourdon').click()
    await button(page, 'Progrès').click()
    await page.waitForFunction(() => (globalThis as Any).sounding() === 0)
    await button(page, 'Réglages').click()
    assert((await saved(page, 'settings')).droneRegister === 'mid', 'hauteur du bourdon non enregistrée')
    await page.evaluate(() => localStorage.clear())
  }
}

const midiOf = (frequency: number) => Math.round(69 + 12 * Math.log2(frequency / 440))

/** The single note played since `forget`, or the lowest one. */
async function lowestHeard(page: Any): Promise<number> {
  await page.waitForFunction(() => (globalThis as Any).heard.length > 0)
  return midiOf(Math.min(...(await page.evaluate(() => (globalThis as Any).heard)).map(([f]: number[]) => f)))
}

/** Back from inside an exercise: home, silent, and nothing lost. */
async function goBack(page: Any) {
  await page.goBack()
  await page.getByRole('heading', { name: 'Session du jour' }).waitFor()
  await page.waitForFunction(() => (globalThis as Any).sounding() === 0)
}

async function degrees({ page }: Visit) {
  const NAMES: Record<number, string> = { 0: '1 ou 8', 2: '2', 3: '3 bémol', 5: '4', 7: '5', 8: '6 bémol', 10: '7 bémol' }
  await page.goto(appUrl)
  await button(page, /^Oreille fonctionnelle/).click()
  await page.getByRole('radio', { name: 'Quiz' }).check()
  await page.getByRole('radio', { name: 'Mineur' }).check()
  await page.getByRole('radio', { name: 'Niveau 2' }).check()
  await page.getByLabel('Tonalité').selectOption({ label: 'Fa♯' })
  await checkLayout(page, 'quiz de degrés')

  const choices = page.getByRole('group', { name: 'Degrés' }).getByRole('button')
  const begin = async (name: string) => {
    await forget(page)
    await button(page, name).click()
    const tonic = await lowestHeard(page)
    assert(tonic === 42, `bourdon de Fa♯ : MIDI ${tonic}`)
    await page.waitForTimeout(330)
    await forget(page)
    await button(page, 'Commencer').click()
  }
  const reply = async (rightly: boolean) => {
    await page.locator('[role=group][aria-label=Degrés] button:enabled').first().waitFor()
    assert((await page.locator('[data-lit], [data-testid=name]').count()) === 0, 'la réponse se voit avant de répondre')
    const name = NAMES[mod((await lowestHeard(page)) - 42, 12)]
    assert(name, 'degré joué hors de la gamme mineure')
    const names: string[] = await choices.evaluateAll((all: HTMLElement[]) => all.map((one) => one.getAttribute('aria-label')))
    await page.waitForTimeout(330)
    await choices.nth(names.findIndex((other) => (other === name) === rightly)).click()
    await page.getByRole('status').filter({ hasText: rightly ? /^Oui, c’était/ : /^C’était/ }).waitFor()
  }
  await begin('Commencer la série')
  for (let i = 0; i < 15; i++) {
    await reply(i !== 3 && i !== 7)
    if (i === 3) await checkLayout(page, 'série de degrés')
    await next(page)
  }
  const score: string = await page.getByTestId('score').innerText()
  assert(score.startsWith('13'), `série de degrés : score affiché ${score}`)
  await checkLayout(page, 'bilan des degrés')
  await begin('Refaire en Fa♯')
  await reply(true)
  await goBack(page)
  const { answers, best } = (await saved(page, 'degrees')).results['minor/N2']
  assert(answers.length === 16 && best[6] === 13, `degrés enregistrés : ${answers.length} réponses, ${JSON.stringify(best)}`)
  assert((await saved(page, 'stats')) === null && (await saved(page, 'ear')) === null, 'les degrés ne comptent pas ailleurs')
}

async function singing({ page }: Visit) {
  const SEMITONES: Record<string, number> = { 1: 0, 3: 4, 5: 7 }
  await page.goto(appUrl)
  await button(page, /^Chanter avant de vérifier/).click()
  await page.getByRole('radio', { name: 'Voix grave' }).check()
  await checkLayout(page, 'tessiture')
  await button(page, 'C’est bon').click()
  await forget(page)
  await button(page, 'Commencer').click()
  const tonic = await lowestHeard(page)
  await page.waitForTimeout(330)
  await button(page, 'Passer').click()
  const check = async () => {
    await page.waitForTimeout(330)
    await button(page, 'Chanter tout de suite').click()
    await page.waitForTimeout(330)
    assert((await page.getByText('c’est').count()) === 0, 'la note se voit avant de vérifier')
    await forget(page)
    await button(page, 'Vérifier').click()
    const degree = /degré (\d)$/.exec(await page.locator('h1').innerText())![1]!
    const target = await lowestHeard(page)
    assert(mod(target - tonic, 12) === SEMITONES[degree], `degré ${degree} : MIDI ${target} sur ${tonic}`)
    assert(target >= 43 && target <= 62, `cible hors de la tessiture : MIDI ${target}`)
    return degree
  }
  const degree = await check()
  await page.waitForTimeout(330)
  await button(page, 'À retravailler').click()
  await checkLayout(page, 'note vérifiée')
  await page.waitForTimeout(330)
  await button(page, 'Recommencer cette question').click()
  assert((await check()) === degree, 'une autre question à la place du nouvel essai')
  await page.waitForTimeout(330)
  await button(page, 'Suivante').click()
  await page.getByText('Question 2').waitFor()
  await button(page, 'Terminer').click()
  await button(page, 'Travailler seulement ça').waitFor()
  await checkLayout(page, 'bilan du chant')
  await goBack(page)
  const { results, range } = await saved(page, 'singing')
  assert(JSON.stringify(results) === JSON.stringify({ [`d:major:${degree}`]: ['again', 0, 0, 1] }), `chant enregistré : ${JSON.stringify(results)}`)
  assert(range.low === 43, 'tessiture non enregistrée')
}

async function offline({ page, context }: Visit) {
  await page.goto(appUrl)
  const ready = await page.evaluate(() =>
    Promise.race([
      navigator.serviceWorker.ready.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 8000)),
    ]),
  )
  assert(ready, 'le service worker ne s’est pas installé')
  await context.setOffline(true)
  server.closeAllConnections()
  await page.reload()
  await button(page, /^Lecture clé de fa/).click()
  await answer(page, 'Lecture clé de fa', true)
}

const blockStorage = () =>
  Object.defineProperty(window, 'localStorage', {
    get() {
      throw new DOMException('blocked', 'SecurityError')
    },
  })

async function noStorage({ page }: Visit) {
  await page.goto(appUrl)
  await page.getByText('Ton navigateur bloque l’enregistrement').waitFor()
  await button(page, /^Orthographe mentale/).click()
  await answer(page, 'Orthographe mentale', true)
  await next(page)
  await answer(page, 'Orthographe mentale', false)
}

async function sandbox({ page }: Visit) {
  await page.goto(frameUrl)
  await page.locator('iframe').waitFor()
  const frame = page.frames()[1]
  await button(frame, /^Lecture clé de fa/).click()
  await answer(frame, 'Lecture clé de fa', true)
  await button(frame, 'Terminer').click()
  await button(frame, /^Retour/).click()
  await forget(frame)
  await button(frame, /^Orthographe mentale/).click()
  await answer(frame, 'Orthographe mentale', true)
}

async function version({ page }: Visit) {
  await page.goto(`${appUrl}#reglages`)
  const text: string = await page.getByText(/Version \d/).innerText()
  const found = /Version (\d+\.\d+\.\d+(?:, \w+)?)/.exec(text)![1]!
  console.log(`  Version ${found}`)
  if (commit) assert(found.includes(commit.slice(0, 7)), `commit ${commit.slice(0, 7)} attendu, en ligne : ${found}`)
  await page.getByRole('link', { name: /Licences/ }).click()
  await page.getByRole('heading', { name: 'Composants tiers' }).waitFor()
}

// --- Run

if (!liveUrl) {
  const built = spawnSync('npm', ['run', 'build', '--silent'], { encoding: 'utf8', shell: process.platform === 'win32' })
  if (built.status !== 0) {
    console.error(`Le build a échoué.\n${built.stdout}${built.stderr}`)
    process.exit(1)
  }
}
await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve))
const origin = `http://localhost:${(server.address() as AddressInfo).port}`
const appUrl = liveUrl ? new URL('./', liveUrl).href : origin + BASE
const frameUrl = `${origin}/frame.html`
giveUpAfter(120)
const browser = await openBrowser()
console.log(`Essai de ${appUrl}`)

const scenarios: [string, () => Promise<void>][] = [
  ['version et licences', () => visit(version)],
  ['les quatre exercices, justes et faux', () => visit(exercises)],
  ['une étape de leçon jusqu’au quiz', () => visit(lesson)],
  ['le bourdon', () => visit(drone)],
  ['une série de degrés, puis Retour', () => visit(degrees)],
  ['une question chantée, puis Retour', () => visit(singing)],
  ['rechargement hors connexion', () => visit(offline)],
  ['stockage bloqué', () => visit(noStorage, { init: blockStorage })],
  ['cadre isolé (sandbox)', () => visit(sandbox)],
]
let failures = 0
for (const [name, run] of scenarios) {
  try {
    await run()
    console.log(`ok     ${name}`)
  } catch (error) {
    failures++
    // Playwright adds its whole log: the first lines tell what was expected.
    const lines = stripVTControlCharacters((error as Error).message).split('\n').filter((line) => line.trim())
    console.log(`ÉCHEC  ${name}\n    ${lines.slice(0, 4).join('\n    ')}`)
  }
}
await browser.close()
server.close()
server.closeAllConnections()
console.log(failures === 0 ? 'Tout marche.' : `${failures} scénario(s) en échec.`)
process.exitCode = failures === 0 ? 0 : 1
