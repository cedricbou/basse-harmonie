// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/**
 * Licences of what `dist/` contains.
 *   npm run licences          fails if a licence is not allowed or the notices are out of date
 *   npm run licences:update   rewrites THIRD_PARTY_NOTICES.txt
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
export const NOTICES_FILE = 'THIRD_PARTY_NOTICES.txt'

/**
 * Allowed licences, all compatible with LGPL-3.0-or-later, with a sentence that
 * their text must contain. Any other one needs a human decision (Apache-2.0, for
 * instance, is compatible but may require shipping a NOTICE file).
 */
const ALLOWED: Record<string, string> = {
  MIT: 'Permission is hereby granted, free of charge, to any person obtaining a copy',
  ISC: 'Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that',
  'BSD-2-Clause': 'Redistributions in binary form must reproduce the above copyright notice',
  'BSD-3-Clause': 'Neither the name of',
  'OFL-1.1': 'SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007',
}

/** Development dependencies which leave some of their own code in the build. */
const IN_BUILD_OUTPUT = [
  'rolldown',
  'tailwindcss',
  'vite',
  'workbox-core',
  'workbox-precaching',
  'workbox-routing',
  'workbox-strategies',
]

/** Fonts embedded in the VexFlow entry we import: module name → licence file. */
const FONTS: Record<string, { name: string; file: string }> = {
  academico: { name: 'Academico', file: 'Academico.txt' },
  academicobold: { name: 'Academico', file: 'Academico.txt' },
  bravura: { name: 'Bravura', file: 'Bravura.txt' },
}

interface Component {
  name: string
  licence: string
  text: string
}

const read = (...path: string[]) => readFileSync(join(ROOT, ...path), 'utf8')

function packageAt(path: string): Component {
  const { name, license } = JSON.parse(read(path, 'package.json')) as { name: string; license: string }
  const file = readdirSync(join(ROOT, path)).find((entry) => /^licen[cs]e(\.(md|txt))?$/i.test(entry))
  if (!file) throw new Error(`${name} : aucun texte de licence dans le paquet`)
  let text = read(path, file)
  // Vite appends the licences of its own tooling, which never reaches our build.
  if (name === 'vite') text = text.split(/^# Licenses of bundled dependencies$/m)[0]!
  return { name, licence: license, text }
}

/** Everything distributed, read from the installed packages. */
function components(): Component[] {
  const { packages } = JSON.parse(read('package-lock.json')) as { packages: Record<string, { dev?: boolean }> }
  const runtime = Object.keys(packages).filter((path) => path !== '' && !packages[path]!.dev)
  const paths = new Set([...runtime, ...IN_BUILD_OUTPUT.map((name) => `node_modules/${name}`)])
  const fonts = new Map(Object.values(FONTS).map((font) => [font.name, font.file]))
  return [
    ...[...paths].sort().map(packageAt),
    ...[...fonts].sort().map(([name, file]) => ({
      name: `${name} (police incluse dans vexflow)`,
      licence: 'OFL-1.1',
      text: read('node_modules/vexflow/licenses', file),
    })),
  ]
}

function problems(list: readonly Component[]): string[] {
  return list.flatMap(({ name, licence, text }) => {
    const expected = ALLOWED[licence]
    if (!expected) return [`${name} : licence « ${licence} » absente de la liste autorisée`]
    const found = text.replace(/\s+/g, ' ').includes(expected)
    return found ? [] : [`${name} : le texte fourni ne correspond pas à « ${licence} »`]
  })
}

/** No version numbers: an upgrade only changes this file if a licence changes. */
function notices(list: readonly Component[]): string {
  // Same text, same section.
  const sections = new Map<string, { licence: string; names: string[] }>()
  for (const { name, licence, text } of list) {
    const key = text.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim()
    const section = sections.get(key)
    if (section) section.names.push(name)
    else sections.set(key, { licence, names: [name] })
  }
  const rule = '='.repeat(78)
  return [
    'Composants tiers distribués avec Basse et harmonie\n',
    'Ces composants restent sous leur propre licence, reproduite ci-dessous.',
    'Fichier produit par « npm run licences:update » : ne pas le modifier à la main.\n',
    ...[...sections].map(([text, { licence, names }]) =>
      `${rule}\n${names.join('\n')}\nLicence : ${licence}\n${rule}\n\n${text}\n`),
  ].join('\n')
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** One page for all the texts, with a way back for the installed app, which has no browser bar. */
function licencesPage(): string {
  const section = (id: string, title: string, file: string) =>
    `<h2 id="${id}">${title}</h2>\n<pre>${escapeHtml(read(file))}</pre>`
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Licences – Basse et harmonie</title>
<style>
:root { color-scheme: light dark; --bg: #e4e7e5; --ink: #231b18; --accent: #1c5f84 }
@media (prefers-color-scheme: dark) { :root { --bg: #1d1714; --ink: #f0eae5; --accent: #84bfdc } }
body { max-width: 44rem; margin: 0 auto; padding: 1rem; background: var(--bg); color: var(--ink); font: 1rem/1.5 "Avenir Next", "Segoe UI", Roboto, Arial, sans-serif }
a { color: var(--accent); display: inline-block; padding: .6rem 0 }
ul { list-style: none; padding: 0 }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: .8125rem }
</style>
</head>
<body>
<a href="./#reglages">Retour à l’application</a>
<h1>Licences</h1>
<p>Basse et harmonie, © 2026 cedricbou. Logiciel libre : tu peux le redistribuer et le modifier selon les termes de la GNU Lesser General Public License, version 3 ou toute version ultérieure. Il est fourni sans aucune garantie. La LGPL complète la GNU General Public License ; les deux textes officiels suivent, en anglais.</p>
<ul>
<li><a href="#lgpl">GNU LGPL, version 3</a></li>
<li><a href="#gpl">GNU GPL, version 3</a></li>
<li><a href="#tiers">Composants tiers</a></li>
</ul>
${section('lgpl', 'GNU LGPL, version 3', 'COPYING.LESSER')}
${section('gpl', 'GNU GPL, version 3', 'COPYING')}
${section('tiers', 'Composants tiers', NOTICES_FILE)}
</body>
</html>
`
}

/** What the build must ship. `.txt`: without an extension, a server would offer a download. */
export function licenceFiles(): Record<string, string> {
  return {
    'licences.html': licencesPage(),
    'COPYING.txt': read('COPYING'),
    'COPYING.LESSER.txt': read('COPYING.LESSER'),
    [NOTICES_FILE]: read(NOTICES_FILE),
  }
}

/** Why a bundled module is not covered by the notices, or null if it is fine. */
export function uncovered(moduleId: string): string | null {
  const id = moduleId.replace(/^\0/, '').replaceAll('\\', '/')
  if (!id.includes('node_modules/')) {
    const ours = id.startsWith(ROOT.replaceAll('\\', '/'))
    return ours || /^(vite|rolldown)\//.test(id) ? null : id
  }
  const path = id.split('node_modules/').at(-1)!
  const name = path.split('/').slice(0, path.startsWith('@') ? 2 : 1).join('/')
  const font = /^vexflow\/.*\/fonts\/(\w+)\.js/.exec(path)?.[1]
  if (font && !(font in FONTS)) return `vexflow, police ${font}`
  return components().some((component) => component.name === name) ? null : name
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const list = components()
  const errors = problems(list)
  const expected = notices(list)
  if (errors.length === 0 && process.argv.includes('--write')) writeFileSync(join(ROOT, NOTICES_FILE), expected)
  let current = ''
  try {
    current = read(NOTICES_FILE)
  } catch {
    // Reported below.
  }
  if (current !== expected) errors.push(`${NOTICES_FILE} n’est pas à jour : lance « npm run licences:update »`)
  for (const error of errors) console.error(error)
  if (errors.length > 0) process.exit(1)
  console.log(`Licences : ${list.length} composants distribués, tous autorisés, notices à jour.`)
}
