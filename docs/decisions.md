# Décisions

Courtes et datées. Pour en changer une, ajoute une entrée qui la remplace, et dis pourquoi.

## 2026-12-22 : son réel dans le moteur, écriture sur la portée

La basse s'écrit une octave au-dessus de ce qu'elle joue. Mélanger les deux donne des erreurs d'une
octave difficiles à voir. Le moteur, le manche et le synthé sont donc au son réel ; la portée seule
applique `toWritten`.

## 2026-12-22 : l'orthographe avant la hauteur

Le but est l'harmonie : une tierce mineure de Do est Mi♭. Les notes portent leur orthographe et
`transpose` ne réécrit jamais. S'il faut plus d'une double altération, la question n'est pas posée.

## 2026-12-22 : révision espacée en boîtes

Une carte juste et rapide revient après 1, 3, 7, 16 puis 35 jours ; une erreur la ramène au jour même.
Une réponse juste mais lente ne fait pas progresser : le but est l'automatisme, pas le calcul. Seuils :
5 s, et 6 s sur le manche, où il faut aussi viser. Répondre avant l'échéance ne rapporte rien, pour ne
pas récompenser le bachotage.

## 2026-12-22 : 8 cartes dues, 4 nouvelles, 3 connues

C'est la cible des 15 questions du jour ; un retard prend la place des connues, puis des nouvelles.
`src/review/simulation.test.ts` simule 60 jours avec 85 % de bonnes réponses, dont 80 % rapides. En
moyenne, du jour 31 au jour 60 : 12 dues, 1 nouvelle et 2 connues par jour. Au jour 60 : environ 90
cartes vues, 58 acquises et 24 en attente. Ce sont des joueurs simulés, pas des mesures réelles.

## 2026-12-22 : comparer les registres sans biais

Le registre est tiré d'abord, à parts égales. Tirer parmi toutes les notes en favoriserait certains,
et pas les mêmes selon l'intervalle. Leçons et pratique ciblée sont notées à part : leurs choix ou
leurs registres sont restreints.

Un registre n'est dit plus difficile qu'avec 30 réponses dans chacun, 10 points d'écart et p < 0,002 à
deux tests : deux proportions, et Cochran-Mantel-Haenszel par intervalle. Le seuil est sévère car on
compare trois paires et que le joueur regarde souvent. `src/stats/earSimulation.test.ts` rapporte, pour
500 joueurs simulés par profil et 60 jours :

| Profil | Fausses alertes | Écart de 60 % contre 85 % trouvé |
| --- | --- | --- |
| N1 ascendant, sessions du jour seules | 1,2 % | 83 % |
| N2 mixte, plus 10 questions libres par jour | 3,2 % | 100 % |
| N3 mixte, plus 20 questions libres par jour | 2,6 % | 99,8 % |

Contrepartie : un écart réel mais faible peut ne jamais être annoncé.

## 2026-12-22 : données sur l'appareil, sans export ni import

Choix du propriétaire : pas de compte, pas de serveur, rien à administrer. Contrepartie acceptée :
changer d'appareil ou effacer les données du navigateur fait repartir de zéro. Sur iOS, l'application
installée ne reprend pas non plus les données de Safari.

## 2026-12-22 : dépôt public sous LGPL-3.0-or-later

Choix du propriétaire. Les licences de ce qui est distribué sont limitées à une liste (MIT, ISC, BSD,
OFL), contrôlée en CI. Toute autre demande une décision. Les textes et les notices sont livrés avec
l'application, donc lisibles hors ligne, et « Code source » pointe vers le commit exact.

## 2026-12-22 : la mise à jour n'interrompt jamais

Recharger pendant une session la ferait perdre. La nouvelle version attend que toutes les fenêtres
soient fermées, ou un geste du joueur, refusé tant qu'une autre fenêtre est ouverte.

## 2026-12-22 : GitHub Pages, depuis `main`

Rien à héberger ni à payer. Chaque push sur `main` publie après les vérifications. Les actions sont
figées par leur empreinte, Dependabot propose les mises à jour. Il n'y a pas de préproduction : d'où
`npm run smoke`, et l'accord demandé avant de fusionner.

## 2026-12-22 : Playwright hors des dépendances

L'essai dans un navigateur se lance à la main, avant une livraison et après. L'ajouter au projet et à
la CI téléchargerait un navigateur à chaque fois. À revoir si une régression passe à travers.

## 2026-12-22 : le son « Rond »

Choix du propriétaire, à l'écoute. L'ancien son était sombre dans le grave, et on
craignait d'y confondre quinte et octave. Un son « Clair » marchait, mais les notes semblaient bien plus
hautes, avec l'impression de tricher. Entre les deux, « Rond » a été préféré à « Équilibré ». Mesures de
`npm run audio` :

| | Ancien | Rond |
| --- | --- | --- |
| La1, énergie sous 200 Hz | 92 % | 79 % |
| 1re note quand la 2e commence | -10 dB | -44 dB |
| Intermodulation (La1 + Mi2) | -38 dB | -94 dB |
| Crête la plus forte | 0,83 | 0,61 |

Sur La1, « Équilibré » était à 65 % et « Clair » à 43 %. Le limiteur ne déforme plus rien sous 0,7 : ce n'est
qu'une sécurité. Un intervalle dure 0,4 s de plus, pour séparer les notes ; le chronomètre part
toujours à la fin de l'écoute.

## 2026-12-22 : un nouveau son fait repartir la comparaison des registres

L'ancien son pouvait desservir le grave : mélanger ses réponses à celles du nouveau ferait accuser un
registre à la place du synthé. Chaque réponse à l'oreille note donc la version du son (`CURRENT_SOUND`,
`src/stats/earLog.ts`), et seules celles du son actuel comparent les registres. Rien n'est effacé : les
anciennes comptent dans les autres statistiques d'écoute, et l'écran Écoute explique pourquoi la
comparaison repart. Contrepartie : il faut de nouveau 30 réponses par registre.

## 2026-12-22 : l'oreille fonctionnelle, sur un bourdon

Plan validé par le propriétaire. Reconnaître un degré contre une tonique tenue, puis le chanter avant de
l'entendre, complète les intervalles isolés, dont les limites se sentent surtout dans le grave.

- **Un degré est un chiffre**, compté depuis la gamme majeure : ♭3 aussi en mineur. Une couleur, un nom.
  Triton : « ♯4/♭5 », car l'oreille n'y entend qu'une chose ; il s'écrit en quarte augmentée.
- **1 et 8 sont une seule réponse**.
- **Une tonalité par hauteur**, la plus simple : Ré♭ majeur, mais Do♯ mineur. Les gammes n'ont alors jamais
  de double altération. Six degrés chromatiques en gardent une, comme le ♭2 de Ré♭ (Mi♭♭) : c'est leur nom.
- **Deux hauteurs de bourdon**, Do2 à Si2 et Do3 à Si3, à la demande du propriétaire, qui improvise aussi
  dans l'aigu. Les degrés sont joués une octave au-dessus, jusqu'à Si5. Le manche reste de Si0 à Sol3.
- **Données à part** : ces réponses n'alimentent ni les cartes, ni les statistiques, ni le journal d'écoute.

## 2026-12-22 : le bourdon ne contient que la tonique et sa quinte

La 5e harmonique d'un son ordinaire est une tierce majeure : tenue sous un exercice en mineur, elle
fausserait la couleur. Le bourdon est donc bâti harmonique par harmonique (1, 2, 3, 4, 6, 8, 12, 16).
De ses deux oscillateurs, écartés de 8 centièmes, l'un est bien plus faible : à force égale, ils
s'annuleraient à chaque battement. Le plus fort est presque au centre, pour que l'ensemble soit juste.

Au volume maximal, le bourdon et deux notes restent sous 0,7. Il est donc doux, 16 à 18 dB(A) sous une
note au même réglage : pour l'entendre davantage, on baisse les notes. Mesures : `npm run audio`.

Après écoute, le propriétaire a choisi **Violoncelle, en registre grave, par défaut**. Les deux autres sons,
Pad doux et Orgue feutré, restent au choix dans les réglages, de force égale. Leurs identifiants
enregistrés (`cello`, `pad`, `organ`) ne changent plus.

## 2026-12-22 : des séries courtes, sans rien verrouiller

Une série de degrés a 15 questions dans une seule tonalité, pour que le 1 s'installe. Une tonalité est réussie à
12 sur 15, un niveau avec trois tonalités : on reconnaît alors le degré, pas une hauteur apprise. Le niveau
suivant est proposé, jamais imposé.

Au chant, rien n'écoute le micro : on se juge soi-même, sur le premier essai seulement. Ce n'est donc pas un
score. Un élément « à retravailler » a quatre fois plus de chances d'être tiré qu'un élément juste.

## 2026-12-22 : le degré 1 se chante, mais plus rarement

Le bourdon donne la réponse. Le garder sert à s'accorder sur la tonique ; l'exclure du seul niveau 1 aurait
demandé une règle de plus. Son poids au tirage est donc divisé par quatre à tous les niveaux : environ une
question sur six au niveau 1.

## 2026-12-22 : la note à vérifier est tenue

Le son de basse s'éteint comme une corde pincée : après 3 s, il ne reste rien à comparer avec une voix tenue. La
cible du chant dure donc 3 s et ne perd que 2 dB (`hold`, `src/audio/synth.ts`). Son attaque est un peu plus
douce, pour que deux notes et le bourdon restent sous 0,7. Tous les autres sons sont inchangés, donc
`CURRENT_SOUND` aussi.
