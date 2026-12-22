# Basse et harmonie

Application web d'entraînement quotidien aux intervalles pour basse 5 cordes (B-E-A-D-G).

**En ligne : <https://cedricbou.github.io/basse-harmonie/>**. L'application s'installe sur
téléphone ou ordinateur et marche hors ligne après la première visite. Tout reste sur l'appareil.

- **Session du jour** : 15 questions choisies par révision espacée, avec bilan et série de jours.
- **Entraînement libre** : orthographe mentale, lecture en clé de fa, GPS manche, à l’oreille.
- **Leçons** : reconnaître les intervalles à l'oreille, par étapes (découvrir, comparer, quiz), niveau par niveau et dans chaque sens.
- **Oreille fonctionnelle** : sur un bourdon, explorer la couleur de chaque degré, puis le reconnaître par séries de 15 dans une tonalité, avec sa résolution.
- **Chanter avant de vérifier** : entendre dans sa tête un intervalle ou un degré, le chanter, puis le comparer à la note tenue et se juger soi-même, dans sa tessiture.
- **Progrès** : cartes acquises et temps de réponse par exercice, taux d'erreur par intervalle et par sens, dernières sessions.
- **Écoute** (dans Progrès) : ce que tu reconnais le mieux à l'oreille, par registre et par intervalle, tes confusions, et de quoi les cibler.
- **Réglages** : niveau, sens, notation, son, volume et notes graves à l'oreille ; son, hauteur et volume du bourdon.

## Installation

```sh
npm install
npm run dev
```

## Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` | serveur de développement |
| `npm run build` | vérification des types puis build de production dans `dist/` |
| `npm run preview` | aperçu du build |
| `npm test` | tests unitaires (une seule exécution) |
| `npm run typecheck` | vérification des types |
| `npm run licences` | échoue si une licence n'est pas autorisée ou si les notices sont périmées |
| `npm run licences:update` | met à jour `THIRD_PARTY_NOTICES.txt` |
| `npm run hygiene` | échoue s'il manque un en-tête SPDX, ou si un fichier contient une donnée personnelle ou un secret |
| `npm run check` | tout ce que vérifie l'intégration continue |
| `npm run smoke` | construit l'application et y joue dans un vrai navigateur ; `npm run smoke -- <url>` essaie un site en ligne |
| `npm run audio` | mesure le son du synthé |

Il faut Node 22.18 ou plus récent. `smoke` et `audio` demandent en plus Playwright, installé à part :
ils disent comment s'il manque.

## Structure

- `src/core/` : moteur musical, fonctions pures sans React ni DOM (détail ci-dessous)
- `src/exercises/` : chapitres, tirage et correction des exercices
- `src/review/` : révision espacée, fonctions pures (cartes, boîtes, choix des questions)
- `src/session/` : déroulement d'une session (reducer pur)
- `src/lessons/` : définition des leçons, quiz, progression et repères, sans React
- `src/stats/` : statistiques, réponses à l'oreille, série et réglages dans `localStorage`
- `src/degrees/`, `src/singing/` : oreille fonctionnelle et chant, sans React
- `src/audio/` : synthé basse et bourdon, en Web Audio
- `src/components/` : portée, manche, sélecteurs. Démo : `npm run dev` puis `#gallery`
- `src/pwa/` : service worker, mise à jour et installation
- `scripts/` : licences de ce que contient `dist/`, hygiène du dépôt, essai dans un navigateur, mesure du son
- `src/app/` : écrans, navigation par hash et textes (`wording.ts`)
- `src/App.tsx` : état de l'application, enregistrement des réponses et navigation

Moteur (`src/core/`) :

- `note.ts` : notes (lettre, altération, octave), MIDI, affichage anglo-saxon et solfège
- `interval.ts` : les 13 intervalles, transposition et identification selon l'orthographe
- `fretboard.ts` : manche, cases 0 à 12. Corde 1 = Sol (G) aiguë, corde 5 = Si (B) grave
- `levels.ts` : niveaux N1 à N3 et sens
- `register.ts` : registres grave, médium et aigu
- `degree.ts` : degrés d'une tonalité, niveaux, résolutions, hauteur du bourdon
- `generator.ts` : toutes les questions jouables d’un intervalle et d’un sens

## Révision espacée

Une **carte** est un exercice, un intervalle, un sens et une note de départ sans octave
(`spelling/3m/asc/Eb`). À l’oreille, l’orthographe ne s’entend pas : la carte n’a pas de note de
départ, et 4A et 5d n’en font qu’une. L’octave et la position sont retirées à chaque question.

| Réponse | Effet |
| --- | --- |
| juste et rapide | boîte suivante : retour après 1, 3, 7, 16 puis 35 jours |
| juste mais lente, ou temps inconnu | même boîte (au moins la première), nouveau délai |
| juste avant l’échéance | aucun |
| fausse | boîte 0, à revoir le jour même |

- Rapide : moins de 5 s, 6 s sur le manche (`FAST_MS`). À l’oreille, le temps part à la fin de la
  première écoute. Il est inconnu si la page a été masquée, si les réglages ont été ouverts ou
  au-delà de 60 s.
- Une carte est **acquise** à partir de la boîte 4, donc au plus tôt 11 jours après sa découverte.
- La session vise 8 cartes dues, 4 nouvelles et 3 connues. Si le retard s’accumule, les cartes dues
  prennent la place des autres (`dailyTargets`). La répartition entre exercices, elle, est fixe :
  4/4/4/3 en alternance, ou 5/5/5 sans l’oreille quand le son est coupé.
- `simulation.test.ts` joue 60 jours avec 85 % de bonnes réponses. En moyenne sur le second mois :
  12 cartes dues, 1 nouvelle et 2 connues par jour ; environ 24 cartes en attente au jour 60.

## Écoute et registres

- Le registre dépend de la note la plus grave de l'intervalle : grave de Si0 à Sol♯1 (MIDI 23 à 32),
  médium de La1 à Mi2 (33 à 40), aigu à partir de Fa2. À l'oreille, il est tiré au sort à parts égales,
  indépendamment de l'intervalle et du sens. Sans les notes graves (Réglages), il en reste deux.
- Les 1000 dernières réponses à l'oreille sont gardées, avec leur origine. Seules la session du jour et
  l'entraînement libre comparent les registres : leçons et pratique ciblée ne sont pas tirées à parts égales.
- Chaque réponse note la version du son. Seules celles données avec le son actuel comparent les registres,
  car le son change la difficulté de chacun ; les autres statistiques gardent toutes les réponses.
- Un registre n'est dit plus difficile qu'avec 30 réponses dans chacun, au moins 10 points d'écart et
  p < 0,002, au test de deux proportions comme à celui de Cochran-Mantel-Haenszel, par intervalle. Ce
  seuil sévère tient compte des trois comparaisons, refaites chaque jour (`earSimulation.test.ts`).
- Quiz et paires ciblées ont moins de choix : ils sont comptés à part et ne changent ni les cartes, ni les
  taux d'erreur, ni la série. La pratique d'un seul registre, elle, compte pour les cartes.

## Ajouter une leçon

Les leçons sont des données : `LESSONS` (`src/lessons/lessons.ts`). Une étape a des intervalles, des
registres et un identifiant à ne jamais changer, car il sert à la sauvegarde. Un autre genre de leçon
ajoute sa forme au type `Lesson` et ses écrans. Une étape est réussie à partir de 8 sur 10.

## Ajouter un exercice

1. Ajouter son identifiant à `ExerciseId` et ses types de question et de réponse (`exercises/types.ts`).
2. Le déclarer dans un chapitre de `CHAPTERS` (`exercises/registry.ts`) : l'accueil l'affiche.
3. Compléter le tirage, la correction, `DAILY_EXERCISES`, `FAST_MS`, la vue (`app/screens/exerciseViews.tsx`)
   et les explications (`app/wording.ts`). `npm run typecheck` signale la plupart des oublis.

## Comportement

- Une session du jour interrompue, ou perdue en rechargeant la page, ne compte pas. Les réponses
  déjà données restent dans les statistiques.
- Le bouton Retour, dans une série de degrés ou de chant, ramène à l'accueil : la série s'arrête, les réponses déjà
  données restent.
- « Effacer mes statistiques » garde les réglages et la tessiture.
- Niveau et sens s'appliquent à la session suivante ; notation et son, immédiatement.
- Données : `basse-harmonie:settings`, `basse-harmonie:stats` (format V1, plus `times`),
  `basse-harmonie:cards` (`[boîte, jour]` par carte), `basse-harmonie:ear` (réponses à l'oreille) et
  `basse-harmonie:lessons` (meilleur score par étape et par sens), `basse-harmonie:degrees` et
  `basse-harmonie:singing` (oreille fonctionnelle et chant). Les données de la V1 sont conservées.
- Si le navigateur bloque le son, une question à l’oreille le dit et attend d’avoir été entendue.
  Dans une session du jour, on peut aussi continuer sans ces questions.
- Sans `localStorage`, l'application fonctionne et prévient que rien n'est conservé.
- `dist/` est statique, à chemins relatifs, et ne charge rien d'un autre site. Il faut un serveur
  HTTP : l'ouvrir en `file://` ne marche pas.

## Hors ligne et mises à jour

- `src/pwa/sw.ts` met toute l'application en cache, portée comprise (1,4 Mo). Il n'est enregistré
  que dans le build de production.
- Une nouvelle version se télécharge en arrière-plan et s'applique quand toutes les fenêtres ont été
  fermées, ou par « Mettre à jour » sur l'accueil. Elle ne recharge jamais la page d'elle-même.
- Sans service worker (cadre isolé, navigateur ancien), l'application marche en ligne.

## Livraison

`.github/workflows/ci.yml` vérifie les licences, l'hygiène, les types, les tests et le build sur chaque pull
request. Sur `main`, il publie ensuite `dist/` sur GitHub Pages. Il faut une fois pour toutes choisir
« GitHub Actions » comme source dans Settings > Pages. Chaque version publiée affiche son commit dans
Réglages > À propos.

## Pour aller plus loin

[Architecture](docs/architecture.md), [décisions](docs/decisions.md) et [suite prévue](docs/roadmap.md).
[CLAUDE.md](CLAUDE.md) donne les règles du projet à Claude Code, et à toute personne qui contribue.

## Conventions

**Son réel et écriture.** La basse s'écrit une octave au-dessus du son réel. Tout le moteur
travaille en **son réel** : le manche va de B0 à G3 (MIDI 23 à 55), ce qui s'écrit B1 à G4.
`toWritten` ajoute l'octave et ne sert qu'à l'affichage sur la portée.

**Octaves.** Numérotation scientifique, C4 = Do central = MIDI 60, y compris en affichage
solfège (l'usage français traditionnel l'appelle Do3). L'octave suit la lettre : B♯3 sonne
comme C4, et C♭4 comme B3.

**Orthographe.** Do + 3m donne Mi♭, jamais Ré♯. Si la note exacte demande plus d'une double
altération, `transpose` renvoie `null` : le moteur ne la réécrit jamais autrement.

## Licence

© 2026 cedricbou. Logiciel libre sous licence GNU LGPL, version 3 ou ultérieure
(`LGPL-3.0-or-later`), sans garantie : voir [COPYING.LESSER](COPYING.LESSER), qui complète
[COPYING](COPYING) (GNU GPL v3).

Les composants tiers distribués avec l'application gardent leur licence (MIT, ISC, et SIL OFL pour
les polices Bravura et Academico) : voir [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

Toute contribution est proposée sous la même licence, `LGPL-3.0-or-later`. Un nouveau fichier source
commence par les deux lignes `SPDX` des autres fichiers.
