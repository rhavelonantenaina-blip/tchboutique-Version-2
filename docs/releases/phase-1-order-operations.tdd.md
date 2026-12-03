# Phase 1 — opérations commandes : preuve TDD

Source : parcours défini pendant cette implémentation.

| Garantie | Vérification | Résultat |
| --- | --- | --- |
| Un administrateur de la boutique peut approuver un retour puis le rembourser une seule fois | `tests/order-operations.test.ts` | PASS |
| Une autre boutique ne peut ni consulter ni décider ce retour | `tests/order-operations.test.ts` | PASS |
| Le remboursement met à jour commande, paiement, stock et audit existants | test d'intégration du store + logique `refundOrder` | PASS |
| Une commande suit le flux confirmé → préparation → prête → terminée, sans retour arrière | `tests/order-operations.test.ts` | PASS |
| Confirmation sous 1 h, préparation sous 2 h après confirmation | `tests/order-sla.test.ts` | PASS |
| Après mise à disposition : 1 h dans la ville de la boutique, 24 h hors région | `tests/order-sla.test.ts` | PASS |

RED : méthodes d'opérations absentes (`TypeError: store.listReturnRequests is not a function`).

GREEN : `npx tsx --test tests/order-operations.test.ts tests/server.test.ts`, `npm run typecheck`, `npm run build`.

Limite connue : cette phase ne crée pas encore l'étiquette transporteur ou l'intégration d'un transporteur externe.
