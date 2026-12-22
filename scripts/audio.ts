// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/**
 * Renders the synth offline and measures it, to talk about its sound with figures.
 *   npm run audio                              the app's synth
 *   npm run audio -- src/audio/essai.ts [...]  the same, next to other modules exporting `createBassSynth`
 *
 * The drone is measured too, when the module has one. Everything is at full volume. Fails on a defect (pitch, clipping, end cut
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

/**
 * Runs in the page: the drone, over its two registers, alone and against the
 * degrees played above it. Null for a synth without a drone.
 */
async function measureDrone() {
  const RATE = 48_000
  const { createBassSynth } = (globalThis as Any).Synth
  if (!createBassSynth({ createContext: () => null }).drone) return null
  const NAMES = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]]
  const note = (midi: number) => ({ letter: NAMES[midi % 12]![0], accidental: NAMES[midi % 12]![1], octave: Math.floor(midi / 12) - 1 })
  const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
  const db = (ratio: number) => 20 * Math.log10(ratio + 1e-9)

  /** `later` runs at a given time: offline, the clock has to be stopped for that. */
  async function render(seconds: number, play: (synth: Any) => void, later?: readonly [number, (synth: Any) => void]) {
    const context = new OfflineAudioContext(1, RATE * seconds, RATE)
    // Stopping the clock is not an interruption here.
    Object.defineProperty(context, 'state', { get: () => 'running' })
    const synth = createBassSynth({ volume: 1, droneVolume: 1, createContext: () => context })
    play(synth)
    if (later) {
      void context.suspend(later[0]).then(() => {
        later[1](synth)
        void context.resume()
      })
    }
    return (await context.startRendering()).getChannelData(0)
  }
  function level(samples: Float32Array, frequency: number, from: number, length: number): number {
    const count = Math.floor(RATE * length)
    const offset = Math.floor(RATE * from)
    const turn = (2 * Math.PI * frequency) / RATE
    let re = 0
    let im = 0
    for (let i = 0; i < count; i++) {
      const value = (1 - Math.cos((2 * Math.PI * i) / count)) * samples[offset + i]!
      re += value * Math.cos(turn * i)
      im += value * Math.sin(turn * i)
    }
    return (2 * Math.hypot(re, im)) / count
  }
  const range = (samples: Float32Array, from: number, to: number) => samples.subarray(Math.floor(from * RATE), Math.floor(to * RATE))
  const peak = (samples: Float32Array) => samples.reduce((highest, x) => Math.max(highest, Math.abs(x)), 0)
  const rms = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length)
  /** Sharpest corner of the waveform: what a click is made of. */
  const corner = (samples: Float32Array) => {
    let highest = 0
    for (let i = 2; i < samples.length; i++) highest = Math.max(highest, Math.abs(samples[i]! - 2 * samples[i - 1]! + samples[i - 2]!))
    return highest
  }
  /** IEC 61672 A-weighting, as a gain. */
  const heardAs = (f: number) =>
    1.259 * ((12194 ** 2 * f ** 4) / ((f ** 2 + 20.6 ** 2) * Math.sqrt((f ** 2 + 107.7 ** 2) * (f ** 2 + 737.9 ** 2)) * (f ** 2 + 12194 ** 2)))
  type Partial = readonly [frequency: number, amplitude: number]
  const loudness = (partials: readonly Partial[]) => db(Math.hypot(...partials.map(([f, a]) => a * heardAs(f))))
  const bark = (f: number) => 13 * Math.atan(0.00076 * f) + 3.5 * Math.atan((f / 7500) ** 2)
  /** Threshold under which a tone at `f` is hidden (Schroeder's spreading, a tone hiding another one 10 dB lower). */
  const hiddenBelow = (masker: readonly Partial[], f: number) =>
    10 * Math.log10(
      masker.reduce((sum, [g, a]) => {
        const distance = bark(f) - bark(g) + 0.474
        return sum + a * a * 10 ** ((15.81 + 7.5 * distance - 17.5 * Math.sqrt(1 + distance ** 2) - 10) / 10)
      }, 1e-12),
    )
  /** Averaged over several moments, as a drone beats. Short windows: its oscillators are slightly off the tonic. */
  const partialsOf = (samples: Float32Array, midi: number, moments: readonly number[], count: number): Partial[] =>
    Array.from({ length: count }, (_, i) => {
      const f = (i + 1) * hz(midi)
      return [f, Math.hypot(...moments.map((from) => level(samples, f, from, 0.2))) / Math.sqrt(moments.length)]
    })

  // What is played above it: one octave over the lowest drone, two over the highest.
  const notes = new Map<number, Partial[]>()
  for (let midi = 48; midi <= 83; midi++) {
    notes.set(midi, partialsOf(await render(1, (synth) => synth.playNote(note(midi))), midi, [0.15], 8))
  }
  // Notes held under a voice: how much is left just before the end, and nothing after it.
  const HOLD = 3
  const held = { left: 0, end: -Infinity, click: -Infinity }
  let pair = 0
  for (let midi = 36; midi <= 84; midi += 6) {
    const samples = await render(4.5, (synth) => synth.playNote(note(midi), { hold: HOLD }))
    held.left = Math.min(held.left, db(rms(range(samples, 2.75, 3)) / rms(range(samples, 0.1, 0.35))))
    held.end = Math.max(held.end, db(peak(range(samples, 3.8, 4.5)) / peak(samples)))
    held.click = Math.max(held.click, db(corner(range(samples, 3, 4.5)) / corner(range(samples, 2.5, 3))))
    for (const semitones of [3, 7, 12]) {
      const both = [note(midi), note(midi + semitones)]
      pair = Math.max(pair, peak(await render(3.5, (synth) => synth.playMelody([both], { hold: HOLD }))))
    }
  }
  for (let midi = 48; midi <= 71; midi += 1) {
    for (const semitones of [4, 7, 12]) {
      pair = Math.max(pair, peak(await render(1, (synth) => synth.playMelody([[note(midi), note(midi + semitones)]]))))
    }
  }

  const timbres = []
  for (const timbre of ['cello', 'pad', 'organ']) {
    for (const [register, lowest] of [['Grave', 36], ['Médium', 48]] as const) {
      const start = (synth: Any, midi: number) => {
        synth.drone.setTimbre(timbre)
        void synth.drone.start(midi)
      }
      let loudest = 0
      const fifths: number[] = []
      const levels: number[] = []
      const below: number[] = []
      const margins: number[] = []
      let swing = 0
      for (const midi of [lowest, lowest + 4, lowest + 7, lowest + 11]) {
        const samples = await render(8, (synth) => start(synth, midi))
        loudest = Math.max(loudest, peak(samples))
        const partials = partialsOf(samples, midi, Array.from({ length: 20 }, (_, i) => 1 + i / 3), 16)
        fifths.push(db(Math.max(partials[4]![1], partials[9]![1]) / partials[0]![1]))
        levels.push(loudness(partials))
        const steps = Array.from({ length: 68 }, (_, i) => rms(range(samples, 1 + i / 10, 1.1 + i / 10)))
        swing = Math.max(swing, db(Math.max(...steps) / Math.min(...steps)))
        for (let semitones = 12; semitones <= 24; semitones++) {
          const played = notes.get(midi + semitones)!
          below.push(loudness(played) - levels.at(-1)!)
          // Its fundamental alone: the hardest to hear out, as the drone has harmonics right there.
          const [f, a] = played[0]!
          margins.push(db(a) - hiddenBelow(partials, f))
        }
      }
      const STOP = 3
      const stopped = await render(4, (synth) => start(synth, lowest), [STOP, (synth) => synth.drone.stop()])
      const steady = corner(range(stopped, 1.5, 2.9))
      const early = await render(2, (synth) => start(synth, lowest), [0.4, (synth) => synth.drone.stop()])
      const moved = await render(5, (synth) => start(synth, lowest), [STOP, (synth) => synth.drone.start(lowest + 7)])
      const other = timbre === 'cello' ? 'pad' : 'cello'
      const changed = await render(5, (synth) => start(synth, lowest), [STOP, (synth) => synth.drone.setTimbre(other)])
      timbres.push({
        timbre,
        register,
        loudest,
        total: loudest + pair,
        fifth: Math.max(...fifths),
        swing,
        level: levels.reduce((sum, x) => sum + x, 0) / levels.length,
        spread: Math.max(...levels) - Math.min(...levels),
        below: Math.min(...below),
        margin: Math.min(...margins),
        rise: db(rms(range(stopped, 0.96, 1.06)) / rms(range(stopped, 2, 2.9))),
        end: db(peak(range(stopped, STOP + 0.35, 4)) / peak(range(stopped, 2, 2.9))),
        click: db(
          Math.max(corner(range(stopped, 0, 1)), corner(range(stopped, STOP - 0.05, 4)), corner(early), corner(range(moved, STOP - 0.05, 4)) / 1.5) / steady,
        ),
        // Compared with the brighter of the two sounds, before and after.
        change: db(corner(range(changed, STOP - 0.05, 4)) / Math.max(steady, corner(range(changed, 4, 5)))),
      })
    }
  }
  return { pair, held, timbres }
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
  const drone = (await page.evaluate(measureDrone)) as Awaited<ReturnType<typeof measureDrone>>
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
  if (drone) {
    console.log(`  Deux notes ensemble, Do2 à Do7     crête ${fr(drone.pair, 2)}`)
    console.log(`  Note tenue 3 s                     ${fr(drone.held.left, 1)} dB à la fin au pire, ${fr(drone.held.end)} dB 0,7 s après, angle ${fr(drone.held.click, 1)} dB`)
    for (const d of drone.timbres) {
      console.log(`  Bourdon ${d.timbre}, ${d.register.toLowerCase()}`)
      console.log(`       crête                         ${fr(d.loudest, 2)}, et ${fr(d.total, 2)} avec deux notes, au pire`)
      console.log(`       battement                     ${fr(d.swing, 1)} dB`)
      console.log(`       harmonique 5                  ${fr(d.fifth)} dB`)
      console.log(`       volume perçu                  ${fr(d.level, 1)} dB(A), écart de ${fr(d.spread, 1)} dB selon la tonique`)
      console.log(`       degré joué au-dessus          ${fr(d.below, 1)} dB(A) de plus, au pire`)
      console.log(`       marge avant masquage          ${fr(d.margin, 1)} dB, au pire (estimation)`)
      console.log(`       fondus                        ${fr(d.rise, 1)} dB à 1 s, ${fr(d.end)} dB 0,35 s après l’arrêt, angle ${fr(d.click, 1)} dB, ${fr(d.change, 1)} dB au changement de son`)
    }
  }
  const defects = [
    found.cents.some((c) => Math.abs(c) > 2) && 'note fausse',
    found.loudest >= 1 && 'écrêtage',
    found.stray > -50 && 'repliement audible',
    found.end > -50 && 'fin coupée',
    drone && (drone.held.left < -9 || drone.held.end > -50 || drone.held.click > 3) && 'note tenue qui s’éteint ou qui claque',
    drone?.timbres.some(({ total }) => total > 0.7) && 'bourdon et notes trop forts ensemble',
    drone?.timbres.some(({ fifth }) => fifth > -50) && 'harmonique 5 dans le bourdon',
    drone?.timbres.some(({ swing }) => swing > 6) && 'battement trop marqué',
    drone?.timbres.some(({ margin }) => margin < 6) && 'degré masqué par le bourdon',
    drone?.timbres.some(({ end, click, change }) => end > -50 || click > 3 || change > 3) && 'clic du bourdon',
  ].filter(Boolean)
  if (defects.length > 0) {
    console.log(`  DÉFAUT : ${defects.join(', ')}`)
    process.exitCode = 1
  }
}
await browser.close()
