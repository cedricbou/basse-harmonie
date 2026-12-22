---
name: audit-son
description: Mesurer ou faire évoluer le son du synthé de basse (timbre, grave sourd, clics, écrêtage, chevauchement des notes) et comparer des prototypes.
---

# Auditer le son

Lis d'abord « À l'étude : le timbre du synthé » dans `docs/roadmap.md` : ne refais pas ce qui a été essayé.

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
- **Intermodulation** : des fréquences que le limiteur ajoute quand deux notes sonnent ensemble.

Le script ne mesure ni les clics d'un son coupé, ni le volume perçu : égalise les volumes avant de
comparer deux sons, sinon le plus fort semble meilleur.

## Changer le son

1. Isole une cause à la fois : timbre, enchaînement des notes, limiteur.
2. Fais entendre au propriétaire l'actuel et les prototypes, sur les mêmes intervalles : quinte et octave
   depuis La1, puis dans le médium. Une page locale suffit. Les chiffres ne décident pas à sa place.
3. Après son accord seulement, modifie `src/audio/synth.ts`. `src/audio/audio.test.ts` vérifie la hauteur,
   l'ordre des notes et la coupure. La durée d'un intervalle change le rythme de l'exercice, et le
   chronomètre part à la fin de l'écoute.
4. Un son plus clair rend l'oreille plus facile : les statistiques d'écoute d'avant et d'après ne se
   comparent plus. Dis-le, et note la décision dans `docs/decisions.md`.
