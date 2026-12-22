# Basse et harmonie

Application web d'entraînement quotidien aux intervalles pour basse 5 cordes (B-E-A-D-G).

- **Session du jour** : 15 questions mêlant les trois exercices, avec bilan et série de jours.
- **Entraînement libre** : orthographe mentale, lecture en clé de fa, GPS manche.
- **Progrès** : taux d'erreur par intervalle et par sens, dernières sessions.
- **Réglages** : niveau, sens, notation, son et volume.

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

## Structure

- `src/core/` : moteur musical, fonctions pures sans React ni DOM (détail ci-dessous)
- `src/exercises/` : chapitres, tirage et correction des exercices
- `src/session/` : déroulement d'une session (reducer pur)
- `src/stats/` : statistiques, série et réglages dans `localStorage`
- `src/audio/` : synthé basse Web Audio
- `src/components/` : portée, manche, sélecteurs. Démo : `npm run dev` puis `#gallery`
- `src/app/` : écrans, navigation par hash et textes (`wording.ts`)
- `src/App.tsx` : état de l'application, enregistrement des réponses et navigation

Moteur (`src/core/`) :

- `note.ts` : notes (lettre, altération, octave), MIDI, affichage anglo-saxon et solfège
- `interval.ts` : les 13 intervalles, transposition et identification selon l'orthographe
- `fretboard.ts` : manche, cases 0 à 12. Corde 1 = Sol (G) aiguë, corde 5 = Si (B) grave
- `levels.ts` : niveaux N1 à N3 et sens
- `generator.ts` : tirage des questions, avec hasard injectable et poids par intervalle

## Ajouter un exercice

1. Ajouter son identifiant à `ExerciseId` et ses types de question et de réponse (`exercises/types.ts`).
2. Le déclarer dans un chapitre de `CHAPTERS` (`exercises/registry.ts`) : l'accueil l'affiche.
3. Compléter le tirage, la correction, `DAILY_COUNTS`, la vue (`app/screens/exerciseViews.tsx`)
   et les explications (`app/wording.ts`). `npm run typecheck` signale la plupart des oublis.

## Comportement

- Une session du jour interrompue, ou perdue en rechargeant la page, ne compte pas. Les réponses
  déjà données restent dans les statistiques.
- Niveau et sens s'appliquent à la session suivante ; notation et son, immédiatement.
- Sans `localStorage`, l'application fonctionne et prévient que rien n'est conservé.
- `dist/` est statique, à chemins relatifs, et ne charge rien d'un autre site. Il faut un serveur
  HTTP : l'ouvrir en `file://` ne marche pas.

## Conventions

**Son réel et écriture.** La basse s'écrit une octave au-dessus du son réel. Tout le moteur
travaille en **son réel** : le manche va de B0 à G3 (MIDI 23 à 55), ce qui s'écrit B1 à G4.
`toWritten` ajoute l'octave et ne sert qu'à l'affichage sur la portée.

**Octaves.** Numérotation scientifique, C4 = Do central = MIDI 60, y compris en affichage
solfège (l'usage français traditionnel l'appelle Do3). L'octave suit la lettre : B♯3 sonne
comme C4, et C♭4 comme B3.

**Orthographe.** Do + 3m donne Mi♭, jamais Ré♯. Si la note exacte demande plus d'une double
altération, `transpose` renvoie `null` : le moteur ne la réécrit jamais autrement.
