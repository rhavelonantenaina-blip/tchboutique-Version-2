# TechBoutique

Marketplace multi-boutiques pour Madagascar, organisé en frontend React et backend NestJS.

## Structure

```text
frontend/                         React, Vite, composants, hooks et styles
backend/src/
  modules/                        Cas d’usage NestJS par domaine
    catalog/                       Controller, service et DTO du catalogue
    legacy/                        Adaptateur temporaire des routes non migrées
  infrastructure/persistence/     SQLite et repository d’accès aux données
  legacy/                          API Express en cours d’extraction vers les modules
  app.module.ts                    Composition NestJS
  main.ts                          Bootstrap HTTP, NestJS et frontend
shared/                           Types, règles métier et données communes
tests/                            Tests métier, API, NestJS et architecture
```

Le frontend ne dépend que de `shared/` et de l’API HTTP. Le backend ne dépend jamais du
frontend : les données de démonstration sont placées dans `shared/catalog.seed.ts`.

## Démarrage

```bash
npm install
npm run dev
```

L’application est disponible sur `http://localhost:3000`. NestJS répond sous `/api/v1`.

## Commandes qualité

```bash
npm test
npm run typecheck
npm run build
npm audit --omit=dev
```

## Convention backend

Chaque nouveau domaine suit cette structure :

```text
backend/src/modules/<domaine>/
  dto/                 Contrats d’entrée/sortie
  <domaine>.module.ts  Assemblage NestJS
  <domaine>.controller.ts
  <domaine>.service.ts
```

Les contrôleurs restent minces : ils reçoivent la requête et délèguent au service. Les services
portent les cas d’usage. Les accès à SQLite ou à un fournisseur externe passent par
`infrastructure/`. Les routes présentes dans `legacy/` sont conservées uniquement le temps de
leur migration, sans modifier leur contrat HTTP.
