# Guide de déploiement — TechBoutique

> **Production en ligne : préparation incomplète.** Le stockage applicatif conserve
> un état local et synchronise des instantanés complets vers PostgreSQL de manière
> asynchrone. Plusieurs instances peuvent écraser leurs modifications respectives,
> et une écriture peut être acceptée avant sa persistance distante. Les fonctions
> Netlify et Vercel ne doivent pas servir de backend de production dans cet état.
> Avant ouverture aux clients, remplacer ce mécanisme par des transactions
> PostgreSQL durables et tester les écritures concurrentes et les pannes.
>
> Les pièces jointes sont stockées sur disque local. Prévoir un stockage objet
> privé durable et une procédure de sauvegarde et de restauration testée. Le
> planificateur intégré ne fonctionne pas dans les fonctions serverless.
> La commande `provision:superadmin` ne gère pas PostgreSQL et refuse maintenant
> de s'exécuter si PostgreSQL est configuré. Le bootstrap initial sur base vide
> et la rotation du compte distant doivent être repensés et vérifiés avant usage.
> La commande de migration refuse une base déjà initialisée, mais exige un arrêt
> exclusif de tous les autres écrivains et une sauvegarde vérifiée.
> Configurer les secrets dans l'hébergeur, jamais dans le dépôt. Valider les
> webhooks réels de chaque prestataire avant d'activer les paiements.

## Mode PostgreSQL en ligne

Pour l'environnement de production, définir `DB_DRIVER=postgres` et
`DATABASE_URL` dans l'hébergeur. Dans ce mode, TechBoutique n'ouvre aucun
fichier SQLite local : PostgreSQL est la seule persistance durable. L'absence
ou l'indisponibilité de PostgreSQL arrête le serveur immédiatement.

`SESSION_SECRET` (au moins 32 caractères) est également obligatoire avec
PostgreSQL en production. Le handler serverless applique aussi ce contrôle au
démarrage : sans secret stable partagé par toutes les instances, l'API refuse
de démarrer plutôt que d'émettre des sessions qui échouent sur une autre
instance. La validité des sessions staff est vérifiée dans PostgreSQL, pas
uniquement dans le cache mémoire du processus.

Conserver une seule instance API tant que la persistance repose sur un
instantané complet ; le passage à plusieurs instances exige ensuite des
écritures PostgreSQL transactionnelles par entité.

### Variables Vercel

Dans **Project Settings → Environment Variables**, configurer pour Production :

| Variable | Valeur |
|---|---|
| `DB_DRIVER` | `postgres` |
| `DATABASE_URL` | URL PostgreSQL poolée, conservée comme secret |
| `SESSION_SECRET` | Secret aléatoire d'au moins 32 caractères |
| `SEED_MODE` | `none` |

Après rotation, saisir `DATABASE_URL` directement dans Vercel et redéployer;
ne pas la placer dans `vercel.json`, le dépôt ou le chat. `SEED_MODE=none`
conserve les données déjà présentes. Sur une base vide, il ne crée aucune
donnée de démonstration et seul le compte superadmin de bootstrap est créé.
En production, le mode `mock` est refusé et, si `SEED_MODE` est omis, le mode
`none` est appliqué.

Ce guide couvre les 4 étapes de mise en production :

1. Provisionner le superadmin (compte initial)
2. Créer les ADMIN de chaque boutique
3. Archiver les identifiants dans un coffre-fort
4. Activer les sauvegardes automatiques

---

## 1. Provisionner le superadmin production

Le compte superadmin ne peut **jamais** être créé depuis l'interface ou le dashboard.
Il existe deux méthodes de provisioning, à choisir au premier déploiement.

### Méthode A — Variables d'environnement au démarrage

Le store détecte une base vide en production et crée le superadmin depuis les
variables d'environnement au premier démarrage.

```bash
export NODE_ENV=production
export BOOTSTRAP_SUPERADMIN_EMAIL="owner@votredomaine.mg"
export BOOTSTRAP_SUPERADMIN_NAME="Nom du propriétaire"
export BOOTSTRAP_SUPERADMIN_PASSWORD="Une-vraie-passphrase-unique-2026!"

npm start
```

**Contraintes de sécurité :**

- Email valide (format standard)
- Mot de passe : minimum 12 caractères, au moins une lettre et un chiffre
- Ces variables ne sont utilisées qu'au premier démarrage (base vide)

Après le premier lancement, les variables `BOOTSTRAP_SUPERADMIN_*` ne sont plus
nécessaires et peuvent être retirées de l'environnement.

### Méthode B — Script CLI de provisioning (SQLite uniquement)

Le script CLI fonctionne uniquement avec le stockage SQLite local. Il refuse de
s'exécuter lorsqu'une URL PostgreSQL est configurée, afin de ne pas donner
l'impression que le compte distant a été créé. Pour PostgreSQL/Prisma Compute,
utiliser le bootstrap de la méthode A sur une base vide, puis vérifier le login.

```bash
# Créer le superadmin (premier déploiement)
npm run provision:superadmin -- \
  --email "owner@votredomaine.mg" \
  --password "Une-vraie-passphrase-unique-2026!" \
  --name "Nom du propriétaire"

# Réinitialiser le mot de passe (rotation ultérieure)
npm run provision:superadmin -- \
  --email "owner@votredomaine.mg" \
  --password "Nouvelle-passphrase-unique-2026!"
```

Le mot de passe peut aussi être fourni via variable d'environnement pour éviter
de le laisser dans l'historique du shell :

```bash
SUPERADMIN_PASSWORD="..." npm run provision:superadmin -- --email "owner@votredomaine.mg"
```

**Ce que fait le script :**

- Hache le mot de passe avec scrypt (salt unique) — jamais stocké en clair
- Attribue toutes les boutiques au superadmin
- Enregistre une entrée d'audit `superadmin.create` ou `superadmin.reset`
- Ne crée jamais de doublon (un seul SUPERADMIN garanti)

### Vérification

Connectez-vous au dashboard avec le compte superadmin :

```
POST /api/v1/auth/login
{ "email": "owner@votredomaine.mg", "password": "..." }
```

Si le login réussit, le superadmin est opérationnel.

---

## 2. Créer une boutique et son compte ADMIN initial

Le superadmin crée la boutique et son accès ADMIN initial dans le même formulaire.
Le compte est actif dès que la création est confirmée et son mot de passe est
stocké sous forme hachée.

### Étapes

1. Se connecter avec le compte superadmin
2. Ouvrir **Back-office** → module **Boutiques**
3. Renseigner le nom, le code et la ville de la boutique
4. Renseigner le nom et l'e-mail de connexion de l'ADMIN, puis définir et confirmer son mot de passe
5. Transmettre les identifiants à l'ADMIN par un canal sécurisé; il pourra ensuite modifier son mot de passe
6. Modifier au besoin les informations de présentation et « À propos » de la boutique

### Règles de gouvernance

- Le **superadmin** crée le compte ADMIN initial uniquement dans le formulaire de création de boutique; il ne crée ni n'importe les comptes employés
- Un ADMIN crée uniquement des `MANAGER` et `CASHIER` pour ses propres boutiques
- Chaque compte ADMIN initial est limité à la boutique créée
- Le mot de passe est validé et haché par le serveur; il n'est jamais renvoyé dans la réponse API
- La création d'un `SUPERADMIN` via l'interface est **techniquement impossible** (refusée côté serveur)
- Chaque création est tracée dans le journal d'audit

### URL d’accès par rôle

Chaque profil de personnel dispose d'une URL d'entrée dédiée :

| Rôle | URL |
|---|---|
| SUPERADMIN | `/superadmin` |
| ADMIN | `/admin` |
| MANAGER | `/manager` |
| STOCK_KEEPER | `/stock` |
| ACCOUNTANT | `/comptabilite` |
| SUPPORT | `/support` |
| SELLER | `/vendeur` |
| CASHIER | `/caissier` |
| LIVREUR | `/livreur` |

Après connexion, un utilisateur arrivant sur l'URL d'un autre rôle est dirigé
vers son propre espace; une session déjà ouverte voit un refus et un lien vers
son espace autorisé. Ces URL améliorent l'orientation, mais **ne sont pas un
secret ni une mesure d'autorisation** : les permissions sont contrôlées côté
serveur sur chaque API. L'ancien `/pos` reste un raccourci de caisse pour les
rôles qui disposent de la permission POS.

### Répartition recommandée

| Rôle | Périmètre | Créé par |
|---|---|---|
| SUPERADMIN | Toutes les boutiques, abonnements, gouvernance | Script CLI / env |
| ADMIN | Boutique attribuée (catalog, commandes, équipe) | Créé avec la boutique par SUPERADMIN |
| MANAGER | 1 boutique (stock, ventes, supervision) | ADMIN |
| CASHIER | Caisse / POS | ADMIN |

---

## 3. Archiver les identifiants dans un coffre-fort

Les identifiants superadmin sont **la clé maîtresse** du système. Ils doivent
être stockés hors du dépôt Git et de l'environnement de travail.

### Ce qu'il faut archiver

- Email du superadmin
- Mot de passe (ou la passphrase de provisioning)
- URL de production
- Date de dernière rotation

### Outils recommandés

- **Bitwarden** (open source, auto-hébergeable)
- **1Password** (commercial, équipe)
- **Vaultwarden** (léger, auto-hébergé)
- **Pass** (CLI, GPG)

### Procédure d'archivage

1. Créer une entrée "TechBoutique — Superadmin" dans le coffre
2. Y stocker : URL, email, mot de passe, notes de rotation
3. Restreindre l'accès aux personnes autorisées uniquement
4. Activer l'authentification à deux facteurs (2FA) sur le coffre
5. Documenter la procédure de rotation (voir ci-dessous)

### Rotation du mot de passe

Effectuez une rotation tous les 90 jours ou après tout départ d'un membre de l'équipe :

```bash
# Générer un nouveau mot de passe fort
NEW_PASSWORD=$(openssl rand -base64 24)

# Appliquer la rotation
npm run provision:superadmin -- \
  --email "owner@votredomaine.mg" \
  --password "$NEW_PASSWORD"

# Mettre à jour le coffre-fort avec le nouveau mot de passe
```

⚠️ Après rotation, toutes les sessions actives du superadmin restent valides
jusqu'à leur expiration (8h). Pour invalider immédiatement, redémarrez le serveur
ou révoquez les sessions depuis l'interface.

### Interdictions

- ❌ Ne jamais committer de mot de passe dans Git
- ❌ Ne jamais inclure de secret dans `.env.example`
- ❌ Ne jamais partager le mot de passe par email/chat non chiffré
- ❌ Ne jamais utiliser le compte superadmin pour les opérations quotidiennes
  (créez des ADMIN dédiés à la place)

---

## 4. Activer les sauvegardes automatiques

Le planificateur de sauvegarde intégré sauvegarde SQLite **et** PostgreSQL
automatiquement, avec rétention configurable.

### Configuration

Dans `.env` (ou variables d'environnement) :

```bash
# Répertoire de destination des sauvegardes
BACKUP_DIR="data/backups"

# Nombre de sauvegardes à conserver (rotation)
BACKUP_KEEP="7"

# Intervalle entre sauvegardes en minutes (0 = désactivé)
BACKUP_INTERVAL_MIN="60"
```

### Fonctionnement

- Le scheduler démarre automatiquement au boot de l'application
- Chaque sauvegarde produit un fichier JSON horodaté :
  - `sqlite-2026-11-21T20-30-00.json` (état SQLite)
  - `postgres-2026-11-21T20-30-00.json` (état PostgreSQL)
- Les anciennes sauvegardes sont purgées selon `BACKUP_KEEP`
- Un `unref()` est appelé sur le timer : il ne bloque pas l'arrêt du process

### Sauvegarde manuelle

Pour déclencher une sauvegarde immédiate (utile avant une mise à jour) :

```bash
npm run backup
```

### Vérification

```bash
# Lister les sauvegardes existantes
ls -lh data/backups/

# Vérifier la taille (doit être > 0)
du -sh data/backups/
```

### Stockage off-site (recommandé en production)

Les sauvegardes locales protègent contre la corruption, mais pas contre la perte
du serveur. Pour une protection complète :

1. **Synchroniser vers un stockage distant** (S3, Backblaze B2, etc.) :

```bash
# Exemple avec rclone vers Backblaze B2
rclone sync data/backups/ b2:bucket-techboutique-backups/
```

2. **Planifier la synchronisation** (cron) :

```bash
# Toutes les heures
0 * * * * rclone sync /path/to/data/backups/ b2:bucket-techboutique-backups/
```

3. **Tester la restauration** régulièrement (voir procédure ci-dessous).

### Procédure de restauration

En cas de corruption ou de perte de données :

1. Arrêter l'application
2. Identifier la dernière sauvegarde valide :
   ```bash
   ls -t data/backups/sqlite-*.json | head -1
   ```
3. Restaurer via le script de migration ou en remplaçant la base :
   ```bash
   # Pour SQLite : copier la sauvegarde vers le chemin de la base
   cp data/backups/sqlite-2026-11-21T20-30-00.json data/techboutique.sqlite.json
   # (ou restaurer via l'outil de migration prévu à cet effet)
   ```
4. Redémarrer l'application
5. Vérifier l'intégrité des données (nombre de produits, commandes, utilisateurs)

### Monitoring

Surveillez les logs de sauvegarde :

```bash
# Le scheduler logge chaque tentative
grep '\[backup\]' /var/log/techboutique.log

# Alerte si aucune sauvegarde récente
find data/backups/ -name "*.json" -mmin +120
```

---

## Checklist complète de déploiement

### Avant le premier démarrage

- [ ] Base de données vide ou migrée (SQLite/PostgreSQL)
- [ ] Variables d'environnement configurées (`NODE_ENV=production`, etc.)
- [ ] Secrets de production définis (jamais dans Git)
- [ ] CORS configuré avec l'URL de production (`APP_URL`)
- [ ] HTTPS activé sur le domaine de production

### Provisionnement initial

- [ ] Superadmin créé via CLI ou variables d'env
- [ ] Login superadmin vérifié
- [ ] ADMIN créés pour chaque boutique
- [ ] Test de connexion de chaque ADMIN

### Sécurité

- [ ] Identifiants superadmin archivés dans un coffre-fort
- [ ] 2FA activée sur le coffre-fort
- [ ] Procédure de rotation documentée
- [ ] Audit log activé et consulté régulièrement

### Sauvegardes

- [ ] `BACKUP_DIR` configuré
- [ ] `BACKUP_KEEP` adapté à la volumétrie
- [ ] `BACKUP_INTERVAL_MIN` défini (60 min recommandé)
- [ ] Synchronisation off-site configurée
- [ ] Test de restauration effectué et documenté

### Après déploiement

- [ ] Retirer `BOOTSTRAP_SUPERADMIN_*` de l'environnement (optionnel)
- [ ] Archiver les identifiants dans le coffre-fort
- [ ] Planifier les rotations (90 jours)
- [ ] Configurer le monitoring des sauvegardes

---

## Dépannage

### "BOOTSTRAP_SUPERADMIN_EMAIL doit contenir une adresse email valide"

**Cause** : `NODE_ENV=production` avec base vide mais variables non définies.

**Solution** : Définir les variables `BOOTSTRAP_SUPERADMIN_*` ou utiliser le script CLI.

### Le superadmin ne peut pas se connecter

**Causes** :

1. Mot de passe incorrect (utiliser le script CLI pour réinitialiser)
2. Compte désactivé (vérifier en base de données)
3. Rate limiting (attendre 15 minutes ou redémarrer)

**Solution** :

```bash
# Réinitialiser le mot de passe
npm run provision:superadmin -- --email "owner@votredomaine.mg" --password "NouveauPass2026!"
```

### Impossible de créer un compte employé

**Cause** : Seul un ADMIN de boutique peut créer ou importer des comptes MANAGER et CASHIER.

**Solution** : Se connecter avec l'ADMIN de la boutique concernée. Le superadmin définit
le compte ADMIN initial lors de la création de la boutique; il ne peut pas créer directement les employés.

### Les sauvegardes ne se déclenchent pas

**Vérifications** :

1. `BACKUP_INTERVAL_MIN` > 0
2. Le scheduler démarre (logs `[backup] scheduler started`)
3. Le répertoire `BACKUP_DIR` est accessible en écriture
4. La base de données est initialisée (pas en mode `:memory:`)

**Solution** :

```bash
# Forcer une sauvegarde manuelle pour vérifier
npm run backup

# Vérifier les logs
grep '\[backup\]' /var/log/techboutique.log
```

---

## Références

- Documentation staff : `docs/STAFF-ADMINISTRATION.md`
- Documentation architecture : `docs/architecture.md`
- Variables d'environnement : `.env.example`
- Tests : `tests/staff-administration.test.ts`
