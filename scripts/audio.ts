// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/**
 * Renders the synth offline and measures it, to talk about its sound with figures.
 *   npm run audio                              the app's synth
 *   npm run audio -- src/audio/essai.ts [...]  the same, next to other modules exporting `createBassSynth`
 *
 * Everything is at full volume. Fails on a defect (pitch, clipping, end cut
 * short); the timbre is a matter of taste and is only described.
 */
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { build } from 'vite'
import { giveUpAfter, openBrowser, type Any } from './browser.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

/** A script that sets `globalThis.Synth` to the module's exports. */
async function bundle(entry: string): Promise<string> {
  const output = (await build({
    root: ROOT,
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: { write: false, lib: { entry: resolve(entry), formats: ['iife'], name: 'Synth', fileName: 'synth' } },
  })) as Any
  return [output].flat()[0].output[0].code
}

/** Runs in the page: everything it needs is inside. */
async function measure() {
  const RATE = 48_000
  const { createBassSynth } = (globalThis as Any).Synth
  const NAMES = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]]
  const note = (midi: number) => ({ letter: NAMES[midi % 12]![0], accidental: NAMES[midi % 12]![1], octave: Math.floor(midi / 12) - 1 })
  const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
  const db = (ratio: number) => 20 * Math.log10(ratio + 1e-9)

  async function render(seconds: number, play: (synth: Any) => void): Promise<Float32Array> {
    const context = new OfflineAudioContext(1, RATE * seconds, RATE)
    play(createBassSynth({ volume: 1, createContext: () => context }))
    return (await context.startRendering()).getChannelData(0)
  }
  /** Amplitude of one frequency, over `length` seconds from `from`, with a Hann window. */
  function level(samples: Float32Array, frequency: number, from: number, length: number): number {
    const count = Math.floor(RATE * length)
    const offset = Math.floor(RATE * from)
    let re = 0
    let im = 0
    for (let i = 0; i < count; i++) {
      const value = (1 - Math.cos((2 * Math.PI * i) / count)) * samples[offset + i]!
      re += value * Math.cos((2 * Math.PI * frequency * i) / RATE)
      im += value * Math.sin((2 * Math.PI * frequency * i) / RATE)
    }
    return (2 * Math.hypot(re, im)) / count
  }
  const peak = (samples: Float32Array, from = 0, to = Infinity) => {
    let highest = 0
    for (let i = Math.floor(from * RATE); i < Math.min(samples.length, to * RATE); i++) highest = Math.max(highest, Math.abs(samples[i]!))
    return highest
  }

  // Lowest notes, where an error would be the hardest to notice.
  const cents: number[] = []
  for (const midi of [23, 33, 37, 45]) {
    const samples = await render(1.4, (synth) => synth.playNote(note(midi)))
    let best = 0
    let found = 0
    for (let shift = -30; shift <= 30; shift += 0.5) {
      const value = level(samples, hz(midi) * 2 ** (shift / 1200), 0.1, 1)
      if (value > best) [best, found] = [value, shift]
    }
    cents.push(found)
  }

  // Timbre of single notes, once the attack is over.
  const timbre = []
  for (const [name, midi] of [['Si0', 23], ['La1', 33], ['La2', 45]] as const) {
    const samples = await render(1.4, (synth) => synth.playNote(note(midi)))
    const harmonics = Array.from({ length: Math.floor(16_000 / hz(midi)) }, (_, i) => level(samples, (i + 1) * hz(midi), 0.45, 0.15))
    const energy = (low: number, high: number) =>
      harmonics.reduce((sum, a, i) => ((i + 1) * hz(midi) >= low && (i + 1) * hz(midi) < high ? sum + a * a : sum), 0)
    const total = energy(0, Infinity)
    timbre.push({
      name,
      shares: [energy(0, 200), energy(200, 1000), energy(1000, Infinity)].map((part) => (100 * part) / total),
      harmonics: [2, 3, 4, 6, 8].map((n) => db(harmonics[n - 1]! / harmonics[0]!)),
    })
  }

  // Aliasing: what sounds halfway between the harmonics, where nothing should.
  const pure = await render(1.4, (synth) => synth.playNote(note(33)))
  let stray = 0
  for (let n = 1; n < 200; n++) stray = Math.max(stray, level(pure, (n + 0.5) * hz(33), 0.2, 0.8))

  // Loudest playback, over the whole neck.
  let loudest = 0
  for (let midi = 23; midi <= 55; midi += 2) {
    for (const semitones of [3, 7, 12]) {
      if (midi + semitones <= 55) {
        loudest = Math.max(loudest, peak(await render(4.5, (synth) => synth.playInterval(note(midi), note(midi + semitones)))))
      }
    }
  }

  // When notes start, as the synth itself schedules them.
  const starts = new Set<number>()
  const start = OscillatorNode.prototype.start
  OscillatorNode.prototype.start = function (when = 0) {
    starts.add(when)
    start.call(this, when)
  }
  const fifth = await render(4.5, (synth) => synth.playInterval(note(33), note(40)))
  OscillatorNode.prototype.start = start
  const [first, second, both] = [...starts].sort((a, b) => a - b) as [number, number, number]

  // Intermodulation: frequencies made by the limiter out of two notes together.
  const [low, high] = [hz(33), hz(40)]
  const belongs = (f: number) => [low, high].some((base) => Math.abs(f - base * Math.round(f / base)) < 4)
  let made = 0
  for (let i = -3; i <= 6; i++) {
    for (let j = -3; j <= 6; j++) {
      const f = i * low + j * high
      if (i !== 0 && j !== 0 && f > 20 && f < 3000 && !belongs(f)) made = Math.max(made, level(fifth, f, both + 0.15, 1))
    }
  }

  return {
    cents,
    timbre,
    stray: db(stray / level(pure, hz(33), 0.2, 0.8)),
    loudest,
    overlap: db(peak(fifth, second - 0.02, second) / peak(fifth, first, first + 0.3)),
    intermodulation: db(made / Math.max(level(fifth, low, both + 0.15, 1), level(fifth, high, both + 0.15, 1))),
    end: db(peak(fifth, 4.45)),
  }
}

giveUpAfter(120)
const entries = ['src/audio/index.ts', ...process.argv.slice(2)]
const scripts = await Promise.all(entries.map(bundle))
const browser = await openBrowser()
const fr = (value: number, digits = 0) => value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
for (const [i, entry] of entries.entries()) {
  const page = await browser.newPage()
  await page.addScriptTag({ content: scripts[i] })
  const found = (await page.evaluate(measure)) as Awaited<ReturnType<typeof measure>>
  await page.close()

  console.log(`\n${entry}`)
  console.log(`  Justesse (Si0, La1, Do♯2, La2)     ${found.cents.map((c) => fr(c, 1)).join(' / ')} centièmes de demi-ton`)
  console.log(`  Crête la plus forte                ${fr(found.loudest, 2)} (1 = écrêtage)`)
  console.log(`  Repliement (La1)                   ${fr(found.stray)} dB par rapport à la fondamentale, au pire`)
  console.log(`  Intermodulation (La1 + Mi2)        ${fr(found.intermodulation)} dB`)
  console.log(`  1re note quand la 2e commence      ${fr(found.overlap)} dB par rapport à sa crête`)
  console.log(`  Fin de la lecture                  ${fr(found.end)} dB`)
  for (const { name, shares, harmonics } of found.timbre) {
    const [low, mid, high] = shares as [number, number, number]
    console.log(`  ${name}, énergie                       ${fr(low)} % sous 200 Hz, ${fr(mid)} % jusqu’à 1 kHz, ${fr(high, 1)} % au-dessus`)
    console.log(`       harmoniques 2, 3, 4, 6, 8     ${harmonics.map((h) => fr(h)).join(' / ')} dB`)
  }
  const defects = [
    found.cents.some((c) => Math.abs(c) > 2) && 'note fausse',
    found.loudest >= 1 && 'écrêtage',
    found.stray > -50 && 'repliement audible',
    found.end > -50 && 'fin coupée',
  ].filter(Boolean)
  if (defects.length > 0) {
    console.log(`  DÉFAUT : ${defects.join(', ')}`)
    process.exitCode = 1
  }
}
await browser.close()
