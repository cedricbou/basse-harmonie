---
name: audit-son
description: Mesurer ou faire évoluer le son du synthé de basse (timbre, grave sourd, clics, écrêtage, chevauchement des notes) et comparer des prototypes.
---

# Auditer le son

Lis d'abord « le son « Rond » » dans `docs/decisions.md` : le propriétaire a choisi ce son à l'écoute, après
en avoir écarté d'autres. Les prototypes `balanced` et `bright` sont sur la branche `claude/timbre`.

```sh
npm run audio                                  # le synthé de l'application
npm run audio -- src/audio/essai.ts            # le même, comparé à un prototype
```

Un prototype est une copie de `src/audio/synth.ts` posée à côté, pour garder ses imports, et qui exporte
aussi `createBassSynth`. **Ne le commite pas.**

## Lire les mesures

- **Justesse, crête, repliement, fin** : des défauts objectifs. Le script échoue s'il en trouve.
- **Énergie** : la part sous 200 Hz dit si le son est sombre. Un petit haut-parleur la rend mal : le
  grave s'y reconnaît à ses harmoniques.
- **Harmoniques 2, 3, 4…**, par rapport à la fondamentale : plus elles sont fortes, plus la note est
  facile à situer, et plus elle semble haute.
- **1re note quand la 2e commence** : le chevauchement. Plus c'est bas, plus les notes sont séparées.
- Références du son « Rond » : 79 % sous 200 Hz sur La1, 1re note à -44 dB, intermodulation à -94 dB, crête
  à 0,61. La crête doit rester sous 0,7 : au-delà, le limiteur déforme (`KNEE`).
- **Intermodulation** : des fréquences que le limiteur ajoute quand deux notes sonnent ensemble.

Le script ne mesure ni les clics d'un son coupé, ni le volume perçu : égalise les volumes avant de
comparer deux sons, sinon le plus fort semble meilleur.

## Le bourdon

`npm run audio` le mesure pour chaque timbre et chaque registre. Il échoue si le bourdon et deux notes
dépassent 0,7 ensemble (somme des crêtes, donc au pire), si la 5e harmonique apparaît, si le battement passe
6 dB, si la fondamentale d'un degré est à moins de 6 dB du masquage, ou si un fondu s'entend. L'**angle**
compare la cassure la plus vive des fondus à celle du son tenu : proche de 0 dB, il n'y a pas de clic. Le
**masquage** est une estimation, d'après un modèle simple de l'oreille.

## Changer le son

1. Isole une cause à la fois : timbre, enchaînement des notes, limiteur.
2. Fais entendre au propriétaire l'actuel et les prototypes, sur les mêmes intervalles : quinte et octave
   depuis La1, puis dans le médium. Une page locale suffit. Les chiffres ne décident pas à sa place.
3. Après son accord seulement, modifie `src/audio/synth.ts`. `src/audio/audio.test.ts` vérifie la hauteur,
   l'ordre des notes et la coupure. La durée d'un intervalle change le rythme de l'exercice, et le
   chronomètre part à la fin de l'écoute.
4. Un autre son change la difficulté de chaque registre : ajoute 1 à `CURRENT_SOUND` (`src/stats/earLog.ts`).
   La comparaison des registres repart alors de zéro, sans rien effacer, et l'écran Écoute le dit. Note la
   décision dans `docs/decisions.md`.
