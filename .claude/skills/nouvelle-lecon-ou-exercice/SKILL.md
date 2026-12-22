---
name: nouvelle-lecon-ou-exercice
description: Ajouter ou modifier une leçon, une étape de leçon, un exercice ou un chapitre dans Basse et harmonie. Fichiers à toucher, données à préserver et tests attendus.
---

# Nouvelle leçon ou nouvel exercice

Avant de coder, fais valider : ce que l'on apprend, une question type avec sa réponse, ce qui compte
comme réussi. Le contenu est **original** : rien ne vient du livre d'harmonie, et d'une chanson on ne
cite que le titre.

## Une étape ou une leçon du genre existant

1. Ajoute-la à `LESSONS` (`src/lessons/lessons.ts`), avec un identifiant neuf. Il est enregistré : ne
   renomme et ne réutilise jamais ceux qui existent. Déplacer une étape ou changer son titre est sans danger.
2. Changer les intervalles ou les registres d'une étape existante laisse valable un score obtenu dans
   d'autres conditions : crée plutôt une nouvelle étape.
3. Repères (`src/lessons/hints.ts`) : n'ajoute un titre de chanson que si l'intervalle est vérifié, et
   ajuste le test « tunes: only those checked ».
4. `npx vitest run src/lessons`.

## Un autre genre de leçon

Ajoute sa forme au type `Lesson` (`src/lessons/types.ts`), avec un autre `kind`. Aujourd'hui, `stepsOf`,
`LessonsScreen`, `StepScreen`, `planQuiz`, `QuizConfig` et `sessionTitle` supposent des étapes
d'intervalles : le typage signale une partie des endroits à revoir, pas tous. Si ses réponses ne sont
pas des intervalles, ne les mets pas dans le journal d'écoute (`basse-harmonie:ear`) : il ne sait pas
les lire, et elles fausseraient les statistiques.

## Un exercice

1. `src/exercises/types.ts` : `ExerciseId`, question, réponse. L'identifiant est enregistré.
2. `src/exercises/registry.ts` : dans un chapitre de `CHAPTERS`, ou un nouveau. L'accueil suit.
3. `src/exercises/generate.ts` et `check.ts` : tirage et correction.
4. `src/review/cards.ts` (quelles cartes) et `schedule.ts` (`FAST_MS`). L'ajouter à `DAILY_EXERCISES`
   (`src/review/select.ts`) change la session du jour : c'est une décision de produit. Relis alors
   `dailyQuotas` et relance la simulation.
5. `src/app/screens/exerciseViews.tsx` (vue) et `src/app/wording.ts` (explication, bilan).
6. `npm run typecheck` signale la plupart des oublis, mais pas `DAILY_EXERCISES`.

## Tests

- Tirage : toutes les questions possibles sont jouables sur B0-G3 et bien orthographiées.
- Correction : juste, faux, et les cas enharmoniques.
- Des données enregistrées avant le changement sont relues intactes.
- Ajoute l'exercice ou l'étape à `scripts/smoke.ts`, avec une réponse calculée sans le code de l'application.
- À la main : 360 px, thème sombre, son coupé, notation C D E, clavier.
- Si le tirage à l'oreille change, il reste à parts égales entre registres ; vérifie les taux avec
  `EAR_RUNS=500 npx vitest run earSimulation --silent=false` (environ 4 minutes).

Ensuite : `README.md`, `docs/roadmap.md`, puis la skill `livrer`.
