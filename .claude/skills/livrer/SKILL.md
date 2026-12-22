---
name: livrer
description: Livrer une version de Basse et harmonie. Vérifier, pousser la branche, fusionner dans main avec l'accord du propriétaire, attendre la CI et contrôler le site en ligne.
---

# Livrer

`main` se déploie en production sans autre étape. Rien n'y entre sans un accord explicite du
propriétaire **pour cette livraison**.

1. **Vérifier**, sur une branche `claude/<sujet>` :
   ```sh
   npm run check
   npm run smoke
   ```
   `npm run audio` en plus si le synthé a changé.
2. **Données** : si le changement touche à ce qui est enregistré, joue quelques réponses dans la version
   de `main` (dans un worktree), puis ouvre la nouvelle avec le même `localStorage`. Série, cartes,
   réglages et leçons doivent être là.
3. **Relire** `git diff main` et la liste des fichiers comme un inconnu le fera : nom, adresse, chemin,
   statistiques personnelles, texte ou exercice recopié. Le dépôt et ses messages de commit sont publics.
4. **Documentation** : `docs/roadmap.md`, `docs/decisions.md` s'il y a eu un choix, README si le
   comportement change.
5. **Commit** en français : un titre qui dit ce que le joueur y gagne. Pousse la branche. La CI ne s'y
   lance qu'avec une pull request, ou à la main : `gh workflow run ci.yml --ref <branche>`. Dans les
   conteneurs cloud de Claude, l'API GraphQL de GitHub est bloquée : `gh pr create` et `gh pr checks` échouent.
   Passe par REST :
   ```sh
   gh api repos/cedricbou/basse-harmonie/pulls -f title='…' -f head='claude/<sujet>' -f base=main -f body='…'
   gh run list -R cedricbou/basse-harmonie --branch claude/<sujet> --limit 3
   ```
6. **Demander l'accord** : résume ce qui change pour le joueur, ce qui a été vérifié et ce qui ne l'a pas
   été. Arrête-toi là tant que la réponse n'est pas un oui clair.
7. **Fusionner**, puis suivre la publication :
   ```sh
   gh run list -R cedricbou/basse-harmonie --branch main --limit 3
   gh run watch <id> -R cedricbou/basse-harmonie --exit-status
   ```
8. **Contrôler le site** avec le commit publié :
   ```sh
   git fetch origin main
   npm run smoke -- https://cedricbou.github.io/basse-harmonie/ $(git rev-parse origin/main)
   ```
   Le commit est aussi dans Réglages > À propos. Le cache de GitHub Pages peut garder l'ancienne version
   une dizaine de minutes : réessaie avant de conclure.
9. **Annoncer** : ce qui est en ligne, le commit, et que l'application installée se met à jour en fermant
   toutes ses fenêtres ou avec « Mettre à jour » sur l'accueil.

Si le site est cassé, propose tout de suite un `git revert` : il demande lui aussi l'accord. Vérifie qu'il
relit les données écrites entre-temps.
