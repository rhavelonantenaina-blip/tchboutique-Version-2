# Preuves TDD — durcissement de livraison

Source : recommandations issues de l’audit de production local.

## Parcours couverts

- Comme acheteur, je ne peux pas confirmer un paiement depuis le navigateur ; seul un webhook signé ou le paiement à la livraison peut modifier l’état de paiement.
- Comme fournisseur de paiement, ma signature est vérifiée sur les octets HTTP réellement reçus.
- Comme visiteur anonyme, je ne peux pas saturer les écritures publiques du checkout.
- Comme responsable de release, je ne peux pas produire un APK release signé avec la clé debug.
- Comme caissier, je peux placer une vente en file locale hors-ligne puis la synchroniser à la reconnexion.

## RED → GREEN

| Garantie | RED observé | Correctif | GREEN |
| --- | --- | --- | --- |
| Routes wildcard NestJS actuelles | `tests/release-hardening.test.ts` échouait sur `api/v1/public/*` et `api/v1/webhooks/*` | Syntaxe `{*path}` | Test vert, plus d’avertissement NestJS |
| Release Android sûre | Le build Gradle choisissait `signingConfigs.debug` sans keystore | Échec explicite des tâches release sans `keystore.properties` | Test vert, release non distribuable sans clé dédiée |
| PWA installable | Aucun manifest, service worker ou CI | Manifest, worker, enregistrement web uniquement et workflow qualité | Tests verts |
| Limitation de débit réelle | Le test HTTP envoyait 41 écritures et recevait `200` | Middleware basé sur `req.originalUrl` | 41e requête retourne `429` |

## Spécification vérifiée

| Garantie | Test | Type | Résultat |
| --- | --- | --- | --- |
| PWA, CI, Gradle et routes NestJS restent configurés | `tests/release-hardening.test.ts` | Structure | PASS |
| HMAC sur corps JSON brut et throttling checkout | `tests/nest-api.test.ts` | Intégration HTTP | PASS |
| Paiement direct public absent | `tests/nest-api.test.ts` | Intégration HTTP | PASS |

## Validation finale

```text
npm test             # réussi
npm run typecheck    # réussi
npm run build        # réussi
npm audit --omit=dev # 0 vulnérabilité
npm run android:sync # réussi
```

La signature réelle MVola, Orange Money, Airtel Money ou du prestataire carte nécessite
leurs identifiants de sandbox et leurs spécifications contractuelles ; aucune clé fournisseur
ou clé de signature n’est enregistrée dans ce dépôt.
