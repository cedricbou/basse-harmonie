// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { Button } from '../components/Button'
import { useInstallOption } from '../pwa/install'

const REPOSITORY = 'https://github.com/cedricbou/basse-harmonie'
/** The exact source of this build, when known. */
const SOURCE = __APP_COMMIT__ ? `${REPOSITORY}/tree/${__APP_COMMIT__}` : REPOSITORY
const VERSION = [__APP_VERSION__, __APP_COMMIT__.slice(0, 7)].filter(Boolean).join(', ')

export function InstallSection() {
  const option = useInstallOption()
  if (!option) return null
  return (
    <section className="grid gap-3">
      <h2 className="font-medium">Installer l’application</h2>
      {option.kind === 'prompt' ? (
        <Button variant="secondary" onClick={option.install}>Installer l’application</Button>
      ) : (
        <p className="text-sm text-muted">
          Dans Safari, touche Partager, puis « Sur l’écran d’accueil ». L’application installée
          repart de zéro : elle ne reprend pas les résultats enregistrés dans Safari.
        </p>
      )}
    </section>
  )
}

export function AboutSection() {
  const link = 'inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink'
  return (
    <section className="border-t border-line pt-5 text-sm text-muted">
      <h2 className="font-medium text-ink">À propos</h2>
      <p className="mt-1">
        © 2026 cedricbou. Logiciel libre sous licence GNU LGPL, version 3 ou ultérieure, fourni sans
        garantie. Version {VERSION}.
      </p>
      <ul className="mt-1 flex flex-wrap gap-x-6">
        <li><a className={link} href={SOURCE} target="_blank" rel="noreferrer">Code source</a></li>
        <li><a className={link} href="./licences.html">Licences et composants tiers</a></li>
      </ul>
    </section>
  )
}
