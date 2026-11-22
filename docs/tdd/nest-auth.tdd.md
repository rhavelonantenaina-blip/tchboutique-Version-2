# Preuves TDD — phase 1, authentification staff NestJS

| Garantie | Test | RED | GREEN |
| --- | --- | --- | --- |
| Un module d’authentification NestJS est présent | `tests/architecture.test.ts` | Le dossier `backend/src/modules/auth/` était absent | Test vert après création du module, controller, service et DTO |
| La connexion staff conserve le statut HTTP historique | `tests/nest-api.test.ts` | Nest retournait `201` sur `POST /auth/login` au lieu de `200` | Test vert après réponse explicite `200` |
| Une session staff révoquée ne permet plus de consulter le profil | `tests/nest-api.test.ts` | Cas de régression ajouté pour la révocation | Test vert : `POST /auth/logout` puis `GET /auth/me` retourne `401` |

Validation : `npm test` (17 tests), `npm run typecheck`, `npm run build` et
`npm audit --omit=dev` réussissent.
