# Preuves TDD — migration NestJS et séparation frontend/backend

Source : demande de migration vers NestJS avec architecture orientée objet et clean code.

| Garantie | Test | RED | GREEN |
| --- | --- | --- | --- |
| Le code est séparé entre frontend, backend NestJS et infrastructure | `tests/architecture.test.ts` | Échec : `frontend/src/main.tsx` absent avant la réorganisation | Test vert après déplacement des sources et ajout des modules NestJS |
| NestJS sert réellement le catalogue | `tests/nest-api.test.ts` | Échec HTTP 500 : injection de `CatalogService` indéterminée avec `tsx` | Test vert après injection explicite avec `@Inject()` |
| Les routes non migrées restent accessibles | `tests/nest-api.test.ts` | Échec HTTP 404 : l’adaptateur Express était enregistré après le 404 Nest | Test vert après montage anticipé de l’adaptateur et délégation des routes portées |

Validation finale :

```text
npm run typecheck        # réussi
npm test                 # 17 tests réussis
npm run build            # réussi
npm audit --omit=dev     # 0 vulnérabilité signalée
```

Couverture : le projet ne configure pas encore de commande de couverture. Les nouveaux tests
couvrent la structure, les endpoints NestJS et la compatibilité d’une route historique ; la mise
en place d’un seuil chiffré reste une amélioration dédiée.
