# Architecture technique

## Responsabilités

| Couche | Emplacement | Responsabilité |
| --- | --- | --- |
| Frontend | `frontend/` | Interface React, état de présentation, appels HTTP. |
| API NestJS | `backend/src/modules/` | Contrôleurs, services et DTO par domaine fonctionnel. |
| Infrastructure | `backend/src/infrastructure/` | SQLite, repositories et intégrations techniques. |
| Partagé | `shared/` | Types, règles métier pures et données de catalogue. |
| Transition | `backend/src/legacy/` | Routes Express non encore extraites, derrière l’adaptateur Nest. |

## Flux HTTP

1. NestJS traite les routes déjà migrées : santé, snapshot et recherche catalogue.
2. L’adaptateur `LegacyApiAdapter` reçoit les autres chemins `/api/v1` sans changer leur URL.
3. Un module migré doit remplacer son chemin dans l’adaptateur, puis supprimer l’ancienne route.

## Règles de clean code

- Un contrôleur ne contient pas de règles métier ni d’accès direct à SQLite.
- Un service dépend d’un repository, jamais d’un singleton global.
- Les DTO définissent le contrat des entrées d’API.
- Les types et fonctions pures réutilisables restent dans `shared/`.
- Une migration de domaine inclut un test d’intégration NestJS et conserve la compatibilité HTTP.

## Ordre de migration recommandé

1. Authentification staff et sessions — terminé ; les parcours client restent temporairement dans `legacy/`.
2. Checkout public — réservations, commandes et paiements : terminé.
3. Back-office : produits, catégories et stock.
4. B2B, SAV, notifications et promotions.

À chaque étape, extraire controller, service, DTO et repository avant de retirer la route
correspondante de `backend/src/legacy/`.

## Administration des utilisateurs

Le système d'authentification et de gestion du personnel est **100% NestJS** (pas de Django).
Voir `docs/STAFF-ADMINISTRATION.md` pour :

- Bootstrap sécurisé du premier superadmin (variables d'environnement uniquement)
- Hiérarchie des rôles (SUPERADMIN → ADMIN → MANAGER → CASHIER)
- Routes API de gestion des utilisateurs
- Permissions et validation
- Checklist de déploiement production

## Moteur catalogue universel (enrichissements récents)

Le socle métier du catalogue a été étendu (backend-first, avec tests) :

- **8 types de produits** : `physical`, `variant`, `digital`, `service`, `bundle`,
  `on_demand`, `subscription`, `rental` (voir `shared/types.ts`).
- **Machine à états produit** : `DRAFT → READY → PUBLISHED (active) → ARCHIVED`.
  Le booléen `published` est désormais **dérivé** du statut (`setProductStatus`).
  La publication exige complétude (description, canaux) et prix > 0.
- **Invariants serveur** : unicité de `reference` / `sku` / `barcode` (produits et
  variantes), catégorie active obligatoire, génération de code-barres sans collision.
- **Nouvelles entités** : `ProductMedia`, `SupplierProduct`, `InventoryLocation`,
  `StockLot` (séries/IMEI/lots), `ProductPriceHistory`, `ProductPublication`.
- **Historique de prix** : `updateProductPrice` enregistre avant/après + audit.
- **Transfert de stock corrigé** : `recordStockMovement` (type `transfer`) exige une
  boutique de destination distincte et autorisée, crée **deux mouvements liés**
  (`transferGroupId`) et met à jour source + destination atomiquement.

Tests : `tests/catalog-engine.test.ts`, `tests/stock-transfer.test.ts`.
