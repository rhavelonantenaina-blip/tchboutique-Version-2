# Phase 2 — logistique : preuve TDD

Source : points 1 à 8 définis lors de l’évolution du back-office.

| Garantie | Test | Résultat |
| --- | --- | --- |
| Une commande prête crée une expédition par boutique, avec zone et échéance | `tests/logistics-operations.test.ts` | PASS |
| Les équipes hors périmètre et les sauts d’état transport sont refusés | `tests/logistics-operations.test.ts` | PASS |
| Les échéances d’expédition produisent des alertes SLA | `tests/logistics-advanced.test.ts` | PASS |
| Une livraison nécessite une preuve auditée | `tests/logistics-advanced.test.ts` | PASS |
| Les statuts fournisseur sont normalisés par un adaptateur interne | `tests/logistics-advanced.test.ts` | PASS |
| Un retour lié à un colis doit être reçu avant remboursement | `tests/logistics-advanced.test.ts` | PASS |

RED : contrats absents pour les expéditions, l’adaptateur transporteur, les alertes SLA et les preuves de livraison.

GREEN : `npx tsx --test tests/logistics-advanced.test.ts tests/logistics-operations.test.ts tests/order-operations.test.ts tests/order-sla.test.ts`, `npm run typecheck`, `npm run build`.

Limites connues : le connecteur est volontairement interne (`manual` / `local_partner`) ; aucun appel à un transporteur tiers ni collecte directe de signature/photo n’est effectué. Les références de preuve doivent désigner un actif privé déjà stocké.
