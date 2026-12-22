# Architecture

Le [README](../README.md) décrit chaque dossier et les règles du jeu. Ici : comment les morceaux
s'enchaînent, ce qui est enregistré et ce qui surprend.

## Couches

`core` ne dépend de rien. `exercises` s'appuie sur `core` ; `review`, `lessons`, `session` et `stats`
sur les deux, et un peu les uns sur les autres. Aucun n'importe React : tout s'y teste sans navigateur.
`app` et `components` affichent. `App.tsx` relie le tout.

Le hasard passe par un `Rng` donné en argument, et l'heure par `now` ou `today` : les tests sont
reproductibles. Seul l'écran d'une étape de leçon tire ses exemples avec `Math.random`.

## Trajet d'une réponse

1. `start` (`App.tsx`) crée la session : `createSession` choisit les cartes avec `planDaily` (jour),
   `pickFree` ou `pickPair` (libre), `planQuiz` (leçon).
2. `generateExerciseQuestion` transforme une carte en question : registre, octave, position.
3. À l'oreille, la question ne se répond qu'une fois entendue (`heard`), et le chronomètre part à la
   fin de la première écoute (`ready`).
4. `sessionReducer` corrige avec `checkAnswer` et calcule la nouvelle boîte avec `review`.
5. `answer` (`App.tsx`) enregistre : journal d'écoute, puis statistiques et cartes si
   `countsForReview`. Les quiz et les paires ciblées n'y touchent pas.
6. `advance` passe à la suite. La série ou le score d'une étape ne compte que si `isComplete`.

Ces effets de bord sont dans les gestionnaires d'événements, jamais dans un effet React, que le
mode strict jouerait deux fois en développement.

## Données enregistrées

Tout est dans `localStorage`, sous cinq clés indépendantes, chacune avec `version: 1`.

| Clé | Contenu | Code |
| --- | --- | --- |
| `basse-harmonie:settings` | niveau, sens, notation, son, volume, notes graves | `src/stats/settings.ts` |
| `basse-harmonie:stats` | essais et erreurs, 60 sessions du jour, série, temps récents | `src/stats/stats.ts` |
| `basse-harmonie:cards` | `[boîte, jour]` par carte | `src/review/storage.ts` |
| `basse-harmonie:ear` | 1000 dernières réponses à l'oreille, avec la version du son | `src/stats/earLog.ts` |
| `basse-harmonie:lessons` | sens choisi, meilleur score par étape et par sens | `src/lessons/progress.ts` |

- Une version inconnue donne des données vides, que la réponse suivante écrase. Augmenter `version`
  sans relire l'ancienne efface donc tout : préfère un champ facultatif, comme `times` ou `lowNotes`.
- Clés figées : identifiants d'intervalles, d'exercices, de leçons et d'étapes, `cardKey`, `stepKey`.
  Ajouter est sans danger, renommer ne l'est pas.
- `src/stats/stats.test.ts` (« V1 data ») relit des statistiques et des réglages écrits tels quels par
  la V1, et `src/stats/earLog.test.ts` un journal d'écoute écrit avant la version du son. `cards`,
  `lessons`, `times` et `lowNotes` n'ont pas encore cette copie mot pour mot : avant de toucher à
  l'un d'eux, commence par l'ajouter, à partir de la version en ligne et avec des valeurs inventées.
- Le site partage son origine avec les autres projets GitHub Pages du compte : garde le préfixe
  `basse-harmonie:`, et ne vide jamais `localStorage` ni les caches en entier.

## Son

`createBassSynth` ne crée son `AudioContext` qu'au premier geste. Un nouveau son coupe le précédent.
`playInterval` renvoie deux promesses : `started` (le son est vraiment sorti) et `ended`. Un navigateur
peut bloquer le son sans erreur : seule l'horloge audio qui avance prouve le contraire.

## Hors ligne et mise à jour

`src/pwa/sw.ts` met tout le build en cache. La nouvelle version attend que toutes les fenêtres soient
fermées, ou un appui sur « Mettre à jour » sur l'accueil (`src/pwa/update.ts`). Le service worker
n'existe que dans le build de production : `npm run dev` ne le teste pas, `npm run smoke` si.

## Pièges

- 4A et 5d s'entendent pareil : à l'oreille, `earInterval` ramène tout à `4A`. À l'écrit, ce sont deux
  réponses différentes.
- Un second appui dans les 300 ms est ignoré (`DOUBLE_TAP`). Un test dans le navigateur doit attendre.
- `transpose` renvoie `null` quand l'écriture exacte demanderait un triple bémol ou dièse.
- L'adresse (`#lecons`) sert au bouton Retour. Une session ou une étape ne se restaure pas ainsi.
- VexFlow (1 Mo) n'est chargé qu'à la première portée, depuis `vexflow/bravura`, qui n'embarque que
  deux polices. Un autre point d'entrée en ajouterait, avec leurs licences.
- Le build échoue si du code absent de `THIRD_PARTY_NOTICES.txt` entre dans l'application.
