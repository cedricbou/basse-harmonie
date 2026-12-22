# Suite

À tenir à jour à chaque livraison. Rien de ce qui est « candidat » n'est décidé : le propriétaire choisit.

## En ligne

- **V1** : moteur, orthographe mentale, lecture en clé de fa, GPS manche, session du jour, progrès.
- **V2** : révision espacée, temps de réponse, exercice à l'oreille.
- **PWA** : installation, hors ligne, licences, publication automatique.
- **Écoute et leçons** : comparaison par registre, confusions, pratique ciblée ; première leçon,
  « Reconnaître les intervalles à l'oreille », en 14 étapes et dans les deux sens.

## À l'étude : le timbre du synthé

**Le son de l'application n'a pas changé.** À l'origine : la crainte que le grave soit
trop sourd au casque pour bien y distinguer une quinte d'une octave. Mesures de `npm run audio` sur le synthé en ligne :

- Pas de note fausse, d'écrêtage ni de repliement notable (crête à 0,83, repliement sous -90 dB).
- Son sombre : sur un La1 (55 Hz), une fois l'attaque passée, 92 % de l'énergie est sous 200 Hz.
- Dans un intervalle, la première note n'est qu'à -10 dB de sa crête quand la seconde commence : elles
  se chevauchent.
- Les deux notes ensemble passent dans le limiteur, qui ajoute de l'intermodulation (-38 dB pour La1 et Mi2).

Un prototype « Clair » a été écouté par le propriétaire : il marche, mais les notes semblent bien plus
hautes, au point de donner l'impression de tricher. Deux sons intermédiaires attendent son écoute :

| Sur La1 | En ligne | Rond | Équilibré | Clair |
|---|---|---|---|---|
| Énergie sous 200 Hz | 92 % | 79 % | 65 % | 43 % |
| Centre de gravité spectral | 93 Hz | 131 Hz | 175 Hz | 404 Hz |

Les trois prototypes sont dans `src/audio/synth.ts` sur la branche `claude/timbre` (`TIMBRES` : `round`,
`balanced`, `bright`). Ils séparent aussi les notes et évitent le limiteur. Rien à intégrer sans une
écoute validée par le propriétaire ; voir la skill `audit-son`. Un nouveau son fausserait la comparaison
des registres avec les réponses d'avant : décider alors s'il faut la faire repartir de zéro.

## Candidats

- Leçon : reconnaître les **degrés depuis la tonique**, après une cadence. C'est la suite évoquée par
  le propriétaire dès la première leçon.
- Renversements d'intervalles.
- Triades.
- Questions inversées : donner l'arrivée, trouver le départ ou l'intervalle.
- Intervalles enchaînés.
- Manche contraint : une position ou certaines cordes seulement.
- Chapitres suivants, dans l'ordre du livre d'harmonie du propriétaire. **Ce livre est protégé** : il
  donne l'ordre des notions, rien d'autre. Exercices et textes sont originaux ; ni citation, ni
  exercice recopié, ni scan dans le dépôt. De même, une chanson n'est citée que par son titre.

## Dette connue

- Les formats `cards`, `ear`, `lessons` et les ajouts de `stats` et `settings` n'ont pas de données de
  test copiées mot pour mot de la version en ligne (voir [architecture](architecture.md#données-enregistrées)).
