# MadaConnect Logistics — contrat d'intégration

`MadaConnect Logistics` est le nom du connecteur TechBoutique pour un partenaire local malgache. Ce document définit le contrat à transmettre au transporteur ; il ne prétend pas qu'une API publique portant ce nom existe.

## Variables Vercel

| Variable | Rôle |
| --- | --- |
| `TB_MADACONNECT_API_URL` | Base HTTPS de l'API partenaire, par exemple `https://api.partenaire.mg/v1` |
| `TB_MADACONNECT_API_TOKEN` | Jeton serveur-à-serveur fourni par le partenaire |
| `TB_MADACONNECT_WEBHOOK_SECRET` | Secret HMAC utilisé pour signer les webhooks entrants |

Ne jamais exposer ces variables dans le navigateur, le dépôt, les logs ou une discussion.

## Création d'expédition attendue

`POST {TB_MADACONNECT_API_URL}/shipments`

```json
{
  "reference": "TB-CMD1001-NOVA",
  "merchant_reference": "CMD-1001",
  "recipient": {
    "name": "Client",
    "phone": "+261340000000",
    "address": "Antananarivo"
  }
}
```

Réponse minimale attendue : `{ "tracking_number": "..." }`.

## Webhook attendu

`POST /api/v1/webhooks/madaconnect` avec en-tête `X-MadaConnect-Signature: sha256=<HMAC du corps brut>`.

Corps : `{ "tracking_number": "...", "status": "picked_up|out_for_delivery|delivered|delivery_failed|cancelled", "occurred_at": "ISO-8601" }`.

Les statuts sont normalisés vers les états internes TechBoutique. Toute signature invalide, référence inconnue ou transition impossible doit être rejetée.
