# Administration des utilisateurs — TechBoutique

## Vue d'ensemble

Le système d'authentification et de gestion du personnel utilise **NestJS uniquement** (pas de Django). L'architecture est conçue pour :

- **Sécurité maximale** : aucun superadmin ne peut être créé depuis l'interface
- **Bootstrap sécurisé** : le premier superadmin est provisionné uniquement par variables d'environnement
- **Délégation contrôlée** : le superadmin crée la boutique et son compte ADMIN initial; l'ADMIN crée uniquement les comptes de ses employés

## Hiérarchie des rôles

```
SUPERADMIN (unique, provisionné au bootstrap)
    └── ADMIN (boutique, créé avec la boutique par le superadmin)
            ├── MANAGER (créé par ADMIN)
            └── CASHIER (créé par ADMIN)
```

## Bootstrap du premier superadmin

### Développement

En mode développement (`NODE_ENV !== 'production'`), un compte superadmin de démonstration est automatiquement créé :

- **Email** : `superadmin@techboutique.mg`
- **Mot de passe** : `SuperAdmin2026!`

⚠️ **Ne jamais utiliser ces identifiants en production.**

### Production

En production, le premier superadmin **doit** être configuré via variables d'environnement avant le premier démarrage :

```bash
export BOOTSTRAP_SUPERADMIN_EMAIL="owner@votredomaine.mg"
export BOOTSTRAP_SUPERADMIN_NAME="Nom du propriétaire"
export BOOTSTRAP_SUPERADMIN_PASSWORD="MotDePasseUniqueMinimum12Caractères"
```

**Contraintes de sécurité :**

- Email valide (format RFC 5322 simplifié)
- Mot de passe : minimum 12 caractères, au moins une lettre et un chiffre
- Ces variables ne sont utilisées **qu'une seule fois**, lors de la création initiale
- Après le bootstrap, le superadmin peut modifier son mot de passe depuis l'interface

**Exemple de démarrage en production :**

```bash
# Première fois : créer le superadmin
NODE_ENV=production \
BOOTSTRAP_SUPERADMIN_EMAIL="owner@votredomaine.mg" \
BOOTSTRAP_SUPERADMIN_NAME="Propriétaire" \
BOOTSTRAP_SUPERADMIN_PASSWORD="MonSuperAdmin2026!Secure" \
npm start

# Redémarrages suivants : les variables ne sont plus nécessaires
NODE_ENV=production npm start
```

## Gestion des utilisateurs depuis le dashboard

### Routes API (NestJS)

Toutes les routes nécessitent une authentification staff (token Bearer).

#### Lister les utilisateurs

```http
GET /api/v1/users
Authorization: Bearer <token>
```

**Permissions :**

- `SUPERADMIN` : voit tous les utilisateurs de toutes les boutiques
- `ADMIN` : voit uniquement les utilisateurs de ses boutiques (MANAGER, CASHIER)
- `MANAGER` / `CASHIER` : accès refusé (403)

**Réponse :**

```json
{
  "users": [
    {
      "id": "usr-abc12345",
      "name": "Miora Rakoto",
      "email": "admin.boutique@example.mg",
      "role": "ADMIN",
      "storeIds": ["store-technova", "store-infoconnect"],
      "permissions": ["catalog.read", "catalog.write", ...],
      "active": true
    }
  ]
}
```

⚠️ Le hash du mot de passe n'est **jamais** renvoyé dans les réponses API.

#### Créer un utilisateur

```http
POST /api/v1/users
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Nouvel employé",
  "email": "nouvel.employe@example.mg",
  "password": "MotDePasse2026!",
  "role": "CASHIER",
  "storeIds": ["store-technova"]
}
```

**Permissions :**

- `SUPERADMIN` : ne peut pas créer des comptes employés via cette route; il configure le compte ADMIN initial lors de la création d'une boutique
- `ADMIN` : peut créer `MANAGER`, `CASHIER` uniquement pour ses propres boutiques
- **Tous** : tentative de créer un `SUPERADMIN` → **403 refusé**

**Validations :**

- Email unique dans tout le système
- Mot de passe : minimum 8 caractères, au moins une lettre et un chiffre
- Au moins une boutique valide doit être attribuée
- `ADMIN` ne peut attribuer que ses propres boutiques
- `SUPERADMIN` ne peut **jamais** être créé via cette route

**Réponse (201) :**

```json
{
  "user": {
    "id": "usr-new12345",
    "name": "Nouvel employé",
    "email": "nouvel.employe@example.mg",
    "role": "CASHIER",
    "storeIds": ["store-technova"],
    "permissions": [...],
    "active": true
  }
}
```

**Erreurs courantes (403) :**

- `"Un superadmin est provisionné hors interface, jamais depuis le dashboard."`
- `"Seul un administrateur de boutique peut créer les comptes de ses employés."`
- `"Vous ne pouvez attribuer que vos propres boutiques."`
- `"Email invalide ou déjà utilisé."`

## Permissions par rôle

Les permissions sont définies dans `shared/rules.ts` :

### SUPERADMIN

Accès complet à toutes les fonctionnalités :

- Gestion des boutiques (création, modification, activation/désactivation)
- Gestion des abonnements (plans, paiements, renouvellements)
- Gestion des boutiques et création de leur compte ADMIN initial; consultation des utilisateurs selon les permissions
- Accès à tous les catalogues, commandes, paiements de toutes les boutiques
- Configuration des destinations de paiement globales

### ADMIN (boutique)

Gestion d'une ou plusieurs boutiques :

- Gestion du catalogue de ses boutiques (produits, variantes, stock)
- Gestion des commandes de ses boutiques
- Gestion des utilisateurs de ses boutiques (MANAGER, CASHIER uniquement)
- Consultation des paiements et rapports de ses boutiques
- **Interdit** : créer d'autres ADMIN, modifier les abonnements, accéder aux autres boutiques

### MANAGER

Gestion opérationnelle d'une boutique :

- Gestion du stock et des ventes
- Supervision des caissiers
- Consultation des rapports de base

### CASHIER (Caissier)

Opérations de caisse :

- Enregistrement des ventes POS
- Consultation du catalogue et des prix
- Gestion des sessions de caisse

## Audit et traçabilité

Toutes les créations d'utilisateurs sont enregistrées dans les logs d'audit :

```json
{
  "entityType": "user",
  "entityId": "usr-abc12345",
  "action": "create",
  "actorId": "usr-superadmin",
  "actorName": "Superadmin TechBoutique",
  "storeId": "store-technova",
  "summary": "Création compte admin.boutique@example.mg (ADMIN)",
  "createdAt": "2026-11-21T20:00:00.000Z"
}
```

## Sécurité

### Mots de passe

- **Hachage** : scrypt avec salt unique par utilisateur
- **Stockage** : uniquement le hash (`salt:derivedKey`) en base de données
- **Transmission** : jamais renvoyé dans les réponses API (sanitizeUser)
- **Validation** : minimum 8 caractères, au moins une lettre et un chiffre

### Sessions

- **Tokens** : JWT signés avec `SESSION_SECRET` (HMAC SHA256)
- **Durée** : 8 heures par défaut
- **Stockage** : sessions persistées en base avec possibilité de révocation
- **CSRF** : protection activée pour les routes state-changing

### Rate limiting

- **Login** : 5 tentatives par email/IP toutes les 15 minutes
- **API publiques** : 40 requêtes/minute (commandes, réservations)
- **Webhooks** : 60 requêtes/minute (paiements)

## Tests

Les tests dans `tests/staff-administration.test.ts` valident :

1. ✅ Seul un ADMIN de boutique peut créer des employés
2. ✅ La création de SUPERADMIN depuis l'interface est interdite
3. ✅ La production nécessite un bootstrap explicite (échec sans variables)
4. ✅ Les mots de passe ne sont jamais exposés dans les réponses

Exécution :

```bash
npm test tests/staff-administration.test.ts
```

## Checklist de déploiement

- [ ] Configurer `BOOTSTRAP_SUPERADMIN_EMAIL`, `BOOTSTRAP_SUPERADMIN_PASSWORD`, `BOOTSTRAP_SUPERADMIN_NAME`
- [ ] Démarrer l'application une première fois en production
- [ ] Vérifier que le superadmin peut se connecter
- [ ] Créer une boutique avec le compte et mot de passe de son ADMIN initial
- [ ] Retirer les variables `BOOTSTRAP_SUPERADMIN_*` de l'environnement (optionnel, mais recommandé)
- [ ] Archiver les identifiants du superadmin dans un coffre-fort (1Password, Bitwarden, etc.)
- [ ] Activer les logs d'audit et les sauvegardes automatiques

## Dépannage

### Erreur au démarrage : "BOOTSTRAP_SUPERADMIN_EMAIL doit contenir une adresse email valide"

**Cause** : `NODE_ENV=production` mais les variables bootstrap ne sont pas définies.

**Solution** : Définir les trois variables `BOOTSTRAP_SUPERADMIN_*` avant le premier démarrage.

### Impossible de créer un ADMIN depuis le dashboard

**Cause** : L'utilisateur connecté n'est pas `SUPERADMIN`.

**Solution** : Se connecter avec le compte superadmin provisionné au bootstrap.

### Le superadmin ne peut pas se connecter

**Causes possibles** :

1. Mauvais mot de passe (vérifier `BOOTSTRAP_SUPERADMIN_PASSWORD`)
2. Compte désactivé (vérifier en base de données)
3. Rate limiting (attendre 15 minutes ou redémarrer l'application)

**Solution** : Vérifier les logs de l'application et la table `staff_users` en base.

## Migration depuis l'ancien système

Si vous migrez depuis une ancienne version avec un superadmin codé en dur :

1. **Exporter** les utilisateurs existants (email, hash, rôle, boutiques)
2. **Provisionner** le nouveau superadmin via variables d'environnement
3. **Recréer** les ADMIN via l'interface du nouveau superadmin
4. **Vérifier** que tous les utilisateurs peuvent se connecter
5. **Archiver** les anciens comptes (les désactiver plutôt que les supprimer)

## Références

- Code source : `backend/src/modules/staff/`
- Logique métier : `backend/src/infrastructure/persistence/techboutique.store.ts` (méthodes `createManagedStaffUser`, `listManagedStaffUsers`)
- Tests : `tests/staff-administration.test.ts`
- Documentation API : `docs/architecture.md`