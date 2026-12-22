# Basse et harmonie

PWA d'entraînement quotidien aux intervalles pour basse 5 cordes : orthographe, clé de fa, manche,
oreille, leçons. React, TypeScript, Tailwind, VexFlow, Web Audio. Pas de serveur ni de compte.
En ligne : <https://cedricbou.github.io/basse-harmonie/>. Dépôt **public**, LGPL-3.0-or-later.

Réponds en français et tutoie. L'interface et la documentation sont en français, le code et ses
commentaires en anglais.

## Commandes

```sh
npm ci               # d'abord, si node_modules manque (Node 22.18 ou plus)
npm run dev          # puis #gallery pour voir les composants seuls
npm run check        # licences, hygiène, tests, types et build : comme la CI
npx vitest run src/lessons       # une partie des tests
npm run smoke        # construit et joue dans Chromium ; -- <url> [commit] pour le site en ligne
npm run audio        # mesure le son du synthé
```

`smoke` et `audio` utilisent Playwright, déjà présent dans les conteneurs cloud de Claude. Ce n'est
pas une dépendance : ne l'ajoute pas.

## Où est quoi

- `src/core/` : notes, intervalles, manche, niveaux, registres. Fonctions pures.
- `src/exercises/` : exercices, tirage et correction. `src/lessons/` : leçons, sous forme de données.
- `src/review/` : révision espacée. `src/session/` : déroulement d'une session (reducer pur).
- `src/stats/` : statistiques, journal d'écoute, réglages, lecture et écriture de `localStorage`.
- `src/degrees/`, `src/singing/` : oreille fonctionnelle et chant, sur le socle décrit dans `docs/architecture.md`.
- `src/audio/synth.ts` : le synthé, `drone.ts` : le bourdon. `src/pwa/` : service worker, installation, mise à jour.
- `src/components/`, `src/app/` : interface. Les textes communs et les explications : `src/app/wording.ts`.
- Les tests sont à côté du code (`*.test.ts`), sans navigateur. Pas de linter : suis le style en place.
- `src/App.tsx` : état, enregistrement, son et navigation. Les effets de bord d'une session sont ici.

## Règles non négociables

1. **Orthographe** : une note est une lettre, une altération et une octave. On trouve la lettre
   d'abord, l'altération ensuite, jamais à partir du seul numéro MIDI. Do + 3m = Mi♭, pas Ré♯.
2. **Son réel** : tout le moteur travaille à la hauteur entendue. Seule la portée transpose d'une
   octave, avec `toWritten`, appelé une seule fois (`src/components/staffNotes.ts`).
3. **Basse 5 cordes** : de B0 à G3 (MIDI 23 à 55), cases 0 à 12. Corde 1 = Sol aigu, 5 = Si grave.
4. **Données des joueurs** : ce qui est dans `localStorage` survit à toute mise à jour. Un
   identifiant enregistré ne change jamais et ne ressert pas. Un format ne change qu'avec un test qui
   relit des données écrites par la version en ligne. Une donnée invalide est ignorée, le reste gardé.
5. **Aucune requête externe** à l'exécution : ni police, ni CDN, ni mesure d'audience.
6. L'application marche **hors ligne**, dans un **cadre isolé** (pas de `<form>`, `alert`, `confirm`)
   et avec le **stockage bloqué**.
7. **Statistiques honnêtes** : à l'oreille, le registre est tiré à parts égales, avant la note.
   Leçons et pratique ciblée sont exclues des comparaisons de registres. Pas de conclusion sans
   passer les seuils de `src/stats/earFindings.ts`.
8. **Interface** : couleurs par les tokens de `src/index.css` seulement, sans `dark:`. Tout tient à
   360 px de large, et une cible tactile fait au moins 44 px.
9. **Service worker** : une mise à jour ne recharge jamais la page d'elle-même.

## Dépôt public

- Jamais d'adresse e-mail, de vrai nom, de chemin de machine, de secret ni de statistiques
  personnelles, y compris dans un test, une capture ou un message de commit. Pas de lien de session
  dans un fichier.
- Un nouveau fichier source commence par les deux lignes SPDX des autres.
- Une dépendance est un choix à justifier et à faire valider. Sa licence doit être dans la liste de
  `scripts/licences.ts` ; ensuite `npm run licences:update`. Une contribution est sous la même licence.
- Le livre d'harmonie qui inspire la suite est protégé. Les exercices sont **originaux** : jamais son
  texte, ses exercices ni ses scans. D'une chanson, on ne cite que le titre, jamais la mélodie.

`npm run hygiene` en repère une partie ; le reste demande une relecture du diff.

## Méthode

- La session principale cadre, délègue et vérifie. **Le développement se fait dans des sous-agents**,
  pour économiser son contexte. Donne à chacun l'objectif, les fichiers à lire, les limites et la
  preuve attendue ; demande un rapport court. Un seul modifie le dossier à la fois, sinon des worktrees.
- Avance par petites livraisons, à faire essayer. S'il y a un choix de produit, propose une option et
  attends la validation avant de coder. Un son se juge à l'écoute : fais-le entendre avant de l'adopter.
- Travaille sur une branche `claude/<sujet>`. **`main` se déploie tout seul en production** : n'y
  fusionne et n'y pousse qu'avec l'accord explicite du propriétaire.

**Terminé** veut dire : `npm run check` passe, `npm run smoke` aussi si l'application a changé, le
nouveau comportement a son test, les données existantes sont relues, la documentation est à jour
(`docs/decisions.md` pour un choix, `docs/roadmap.md` pour l'avancement), et ce qui n'a pas été
vérifié est dit.

## Pour aller plus loin, au besoin

- [docs/roadmap.md](docs/roadmap.md) : où en est le projet et ce qui vient. À lire pour choisir la suite.
- [docs/architecture.md](docs/architecture.md) : trajet d'une réponse, données enregistrées, pièges.
- [docs/decisions.md](docs/decisions.md) : pourquoi c'est ainsi. À lire avant de remettre un choix en cause.
- [README.md](README.md) : règles du jeu détaillées (révision, registres, comportement).
- Skills : `nouvelle-lecon-ou-exercice`, `livrer`, `audit-son`.
