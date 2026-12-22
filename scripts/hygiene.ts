// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/**
 * What must never reach this public repository, checked on every file that git
 * tracks or would add: missing licence headers, personal data, secrets, and
 * documents which are not ours to publish.
 *   npm run hygiene
 *
 * It cannot recognise a real name or a copied exercise: that stays a human check.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs|css|html|sh|py)$/
const HEADER = ['SPDX-FileCopyrightText: ', 'SPDX-License-Identifier: LGPL-3.0-or-later']

/** Written by others: their addresses are part of their notices. */
const THIRD_PARTY = /^(THIRD_PARTY_NOTICES\.txt|COPYING(\.LESSER)?|package-lock\.json)$/

/** Books, scans, recordings, archives and key files. The only images are the app's icons. */
const FORBIDDEN_FILE =
  /\.(pdf|epub|docx?|odt|mp3|m4a|wav|flac|ogg|midi?|zip|tar|t?gz|7z|pem|key|p12|pfx)$|(^|\/)\.env(\.|$)|^(?!public\/icons\/).*\.(png|jpe?g|webp|gif|heic|tiff?)$/i

/** None of them matches its own source. */
const LEAKS: readonly (readonly [string, RegExp])[] = [
  ['adresse e-mail', /(?<![\w.+-])(?!git@|[\w.+-]*noreply)[\w.+-]+@(?!(users\.noreply\.github|example)\.)[a-z0-9-]+(\.[a-z0-9-]+)*\.(?!png\b|jpg\b|svg\b)[a-z]{2,}\b/i],
  ['chemin d’une machine', /(?<![\w.])(\/(home|Users)\/[\w.-]+\/|\/(root|tmp)\/[\w.-]+|[A-Z]:\\Users\\)/],
  ['lien ou identifiant de session', /claude\.ai\/(code|chat|share)\/|\bsession_[A-Za-z0-9]{16,}/],
  ['clé privée', /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ['jeton', /\b(gh[oprsu]_\w{30,}|github_pat_\w{30,}|sk-[\w-]{20,}|AKIA[A-Z0-9]{16}|AIza[\w-]{35}|xox[a-z]-[\w-]{10,}|npm_\w{30,}|eyJ[\w-]{10,}\.eyJ[\w-]{10,})/],
  ['identifiants dans une URL', /\bhttps?:\/\/[^\s/:@]+:[^\s/@]+@/],
  ['secret écrit en dur', /\b\w*(password|passwd|secret|api_?key|access_?token)["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i],
]

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
  .split('\0')
  // A file deleted but not committed yet is still listed.
  .filter((file) => file !== '' && existsSync(join(ROOT, file)))

const errors: string[] = []
for (const file of files) {
  if (FORBIDDEN_FILE.test(file)) errors.push(`${file} : ce type de fichier n’a pas sa place dans le dépôt public`)
  const text = readFileSync(join(ROOT, file), 'utf8')
  if (text.includes('\0')) continue
  const lines = text.split('\n')
  if (SOURCE.test(file) && !HEADER.every((tag) => lines.slice(0, 5).some((line) => line.includes(tag)))) {
    errors.push(`${file} : il manque les deux lignes SPDX en tête`)
  }
  if (THIRD_PARTY.test(file)) continue
  lines.forEach((line, i) => {
    // The match itself is not printed: CI logs are public too.
    for (const [what, pattern] of LEAKS) if (pattern.test(line)) errors.push(`${file}:${i + 1} : ${what}`)
  })
}

for (const error of errors) console.error(error)
if (errors.length > 0) process.exit(1)
console.log(`Hygiène : ${files.length} fichiers, en-têtes SPDX présents, aucune fuite repérée.`)
