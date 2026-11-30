# Préparation Prisma Compute

## Architecture cible

| Élément | Hébergement | Rôle |
| --- | --- | --- |
| Frontend React compilé | InfinityFree | Fichiers statiques dans `htdocs` |
| API NestJS | Prisma Compute | API HTTPS publique |
| Base PostgreSQL | À confirmer | Données métier durables |
| Pièces jointes | Stockage objet privé | Fichiers envoyés par les utilisateurs |

InfinityFree ne peut pas exécuter le serveur Node.js : il ne reçoit que le
contenu de `frontend/dist/`. L'URL publique de Compute sera injectée à la
compilation via `VITE_API_BASE_URL`.

## État de la préparation

- Les dépendances Composer/Compute sont installées dans le projet.
- Aucun projet, service, base Compute ou déploiement distant n'a été créé.
- La CLI Prisma n'est pas connectée à un compte ; un déploiement exige une
  session Prisma authentifiée.
- La base PostgreSQL existante contient déjà des données. Elle ne sera ni
  remplacée ni modifiée par cette préparation.

## Décision indispensable sur les données

Prisma Compute peut déclarer une base PostgreSQL gérée dans son graphe de
déploiement. Cette option crée une **nouvelle** base de production : elle ne
reprend pas automatiquement une base Prisma existante.

Deux chemins sont possibles :

1. **Base Compute dédiée** : créer une nouvelle base gérée par Compute, copier
   les données existantes après sauvegarde et vérification, puis conserver la
   base actuelle intacte comme référence/repli.
2. **Conserver la base Prisma actuelle — choix retenu** : adapter l'API Compute
   pour une base externe, sans migration ni import. Son URL est fournie comme
   secret de déploiement typé, jamais incluse dans les fichiers statiques,
   dans le dépôt ou dans une variable versionnée.

Ne pas lancer `migrate:pg` pour ce transfert : cette commande lit SQLite et
refuse désormais une cible déjà initialisée. Un transfert PostgreSQL vers
PostgreSQL doit être une opération dédiée, avec arrêt des écritures, export,
import et contrôle des totaux avant bascule.

## Étapes après ce choix

1. Remplacer les lectures directes de `process.env` par les entrées typées du
   service Compute. L'API en compte actuellement plusieurs dizaines ; ce
   travail inclut l'URL de la base externe et les secrets applicatifs.
2. Déclarer le module Composer, le service Compute, son URL publique et la
   connexion à PostgreSQL externe une fois cette adaptation terminée.
3. Remplacer la persistance par des écritures PostgreSQL transactionnelles. Le
   mécanisme actuel de synchronisation d'instantanés n'est pas sûr avec
   plusieurs instances Compute.
4. Déplacer les pièces jointes et les sauvegardes vers un stockage objet ; le
   disque d'une instance Compute ne doit pas être la source de vérité.
5. Créer le premier superadministrateur directement dans PostgreSQL avec un
   flux contrôlé. Le script `provision:superadmin` actuel est volontairement
   bloqué lorsque PostgreSQL est configuré.
6. Vérifier localement avec `prisma dev`, puis déployer un environnement de
   préproduction et exécuter les parcours connexion, catalogue, commande,
   paiement et sauvegarde/restauration.
7. Après obtention de l'URL HTTPS Compute, compiler le frontend :

   ```bash
   VITE_API_BASE_URL="https://api.example.com" npm run build
   ```

   Puis envoyer uniquement le contenu de `frontend/dist/` dans `htdocs` sur
   InfinityFree, conformément à `docs/INFINITYFREE.md`.

## Garde-fous de mise en ligne

- Ne jamais créer de fausses données en les présentant comme des données réelles.
- Ne basculer le domaine public qu'après validation de CORS, sessions/cookies,
  webhooks de paiement et restauration sur une copie de sauvegarde.
- Les variables et identifiants restent configurés dans l'hébergeur ; aucun
  secret ne va dans le dépôt ni dans les fichiers statiques InfinityFree.
