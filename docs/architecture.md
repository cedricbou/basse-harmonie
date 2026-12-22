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

Tout est dans `localStorage`, sous sept clés indépendantes, chacune avec `version: 1`.

| Clé | Contenu | Code |
| --- | --- | --- |
| `basse-harmonie:settings` | niveau, sens, notation, son, volume, notes graves, volume, hauteur et son du bourdon | `src/stats/settings.ts` |
| `basse-harmonie:stats` | essais et erreurs, 60 sessions du jour, série, temps récents | `src/stats/stats.ts` |
| `basse-harmonie:cards` | `[boîte, jour]` par carte | `src/review/storage.ts` |
| `basse-harmonie:ear` | 1000 dernières réponses à l'oreille, avec la version du son | `src/stats/earLog.ts` |
| `basse-harmonie:lessons` | sens choisi, meilleur score par étape et par sens | `src/lessons/progress.ts` |
| `basse-harmonie:degrees` | oreille fonctionnelle : derniers choix ; par mode et niveau, 300 dernières réponses et meilleur score par tonalité | `src/degrees/storage.ts` |
| `basse-harmonie:singing` | chanter avant de vérifier : derniers choix, tessiture ; par élément, dernier ressenti et nombre de chaque | `src/singing/storage.ts` |

- Une version inconnue donne des données vides, que la réponse suivante écrase. Augmenter `version`
  sans relire l'ancienne efface donc tout : préfère un champ facultatif, comme `times` ou `lowNotes`.
- Clés figées : identifiants d'intervalles, d'exercices, de leçons et d'étapes, `cardKey`, `stepKey`.
  Ajouter est sans danger, renommer ne l'est pas.
- `src/stats/stats.test.ts` (« V1 data ») relit des statistiques et des réglages écrits tels quels par
  la V1, et `src/stats/earLog.test.ts` un journal d'écoute écrit avant la version du son ; les
  réglages d'avant le bourdon, `lowNotes` compris, y sont aussi. `cards`, `lessons` et `times` n'ont pas encore cette copie mot pour mot : avant de toucher à
  l'un d'eux, commence par l'ajouter, à partir de la version en ligne et avec des valeurs inventées.
- Le site partage son origine avec les autres projets GitHub Pages du compte : garde le préfixe
  `basse-harmonie:`, et ne vide jamais `localStorage` ni les caches en entier.

## Son

`createBassSynth` ne crée son `AudioContext` qu'au premier geste. Un nouveau son coupe le précédent.
`playInterval` renvoie deux promesses : `started` (le son est vraiment sorti) et `ended`. Un navigateur
peut bloquer le son sans erreur : seule l'horloge audio qui avance prouve le contraire.

Le bourdon (`src/audio/drone.ts`) partage ce contexte, mais a son propre volume et ne passe pas par le
limiteur. `stopNotes` ne coupe que les notes ; `stop`, appelé quand on change d'écran ou que la page est
masquée, coupe tout.

## Oreille relative : le socle commun

Deux exercices, « Oreille fonctionnelle » (`degrees`) et « Chanter avant de vérifier » (`singing`),
partagent ce socle. Ils s'ouvrent depuis l'accueil, ou par `#degres` et `#chant`.

- **`src/core/degree.ts`** : identifiants enregistrés (`1 b2 2 b3 3 4 #4 5 b6 6 b7 7 8`), comptés depuis la
  gamme majeure même en mineur. `levelDegrees` est ce qu'on joue, `levelChoices` ce qu'on propose (1 et 8 n'y
  font qu'un, `degreeChoice` ramène l'un à l'autre). `TONICS[mode]` donne les 12 tonalités, `droneNote(tonique,
  registre)` la note du bourdon, `degreeNote(noteDuBourdon, degré)` celle à jouer, une octave au-dessus.
  `resolution` et `installationPhrase` sont des suites de degrés.
- **`synth.drone`** : `start(midi)`, qui rejoint aussi une autre tonique en fondu, `stop`, `setVolume`, `setTimbre`, et
  `getState`/`subscribe`. `App.tsx` y applique le volume et le son réglés : un exercice n'a pas à s'en occuper. L'état (`off`, `starting`, `playing`, `blocked`) dit ce qui sonne vraiment.
- **`synth.playMelody(étapes, { onStep, pace, hold })`** : une étape est une note ou plusieurs ensemble. `onStep` est
  appelé quand l'oreille reçoit l'étape, retard du casque compris si le navigateur le donne. `hold` tient la
  dernière étape, en secondes, sans qu'elle s'éteigne : c'est la cible à comparer avec sa voix.
- **Dans l'interface** : `DroneControls` (lecture, hauteur, volumes ; `button={false}` quand l'écran lance déjà le
  bourdon), `DroneButton` seul, `DroneSettings` (la section des réglages ; la hauteur et le volume sont le même
  réglage), `useDrone`, et `useMelody` (étape entendue, son bloqué, lecture coupée). `relativeEarFields.tsx` : niveau,
  mode, tonalité, dans cet ordre sur les deux écrans, et le message quand le son est coupé.

Règles :

- Chaque exercice ne modifie que son dossier (`src/degrees/` ou `src/singing/`), son écran, et au besoin
  un sous-dossier de `src/app/screens/` à son nom. Le reste est commun : une modification se fait à part.
- Textes dans `wording.ts` du dossier. Un degré s'affiche en chiffre, jamais en nom de note.
- `src/degrees/` et `src/singing/` n'importent pas React, et s'exportent par leur `index.ts`.
- On enregistre par `onUpdate`, depuis un gestionnaire d'événement. Un nouveau champ est facultatif et
  vérifié à la lecture. `hasDegreesResults` et `hasSingingResults` disent s'il y a des résultats à effacer.
- Rien n'est écrit dans `ear`, `cards` ni `stats` : ces réponses ne mesurent pas la même chose.
- Les notes montent jusqu'à Si5, hors du manche : jamais `isInRange`, ni position.
- `DroneControls` reste sur les deux écrans : `npm run smoke` s'en sert.
- Une série n'a pas d'adresse à elle : Retour ramène à l'accueil. On enregistre donc chaque réponse aussitôt donnée,
  et la série de degrés dès sa dernière réponse. Seule la série en cours est perdue.
- « Effacer mes statistiques » efface les résultats, pas les derniers choix ni la tessiture (`resetDegrees`,
  `resetSinging`).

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
