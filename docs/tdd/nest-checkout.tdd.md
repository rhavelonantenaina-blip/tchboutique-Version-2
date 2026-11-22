# Preuves TDD — phase 2, checkout NestJS

| Garantie | Test | RED | GREEN |
| --- | --- | --- |
| Le module checkout existe | `tests/architecture.test.ts` | Le module était absent | Test vert après ajout du module, controller, service et DTO |
| Une réservation de stock est exécutée par NestJS | `tests/nest-api.test.ts` | Endpoint absent du module | Test vert : `POST /public/cart/reserve` retourne `200` |
| Commande et paiement conservent le flux idempotent | `tests/nest-api.test.ts` | Le flux était encore traité par la route legacy | Test vert : création commande `201`, paiement `201`, stock et paiement gérés par le store transactionnel existant |

Validation : `npm test`, `npm run typecheck`, `npm run build` et
`npm audit --omit=dev` réussissent.
