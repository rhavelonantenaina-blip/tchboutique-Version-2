# Guide de déploiement — TechBoutique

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

### Méthode B — Script CLI de provisioning (recommandé)

Le script CLI fonctionne à tout moment, même sur une base existante. Il crée le
superadmin si absent, ou réinitialise son mot de passe s'il existe déjà.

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

## 2. Créer les ADMIN de chaque boutique

Une fois le superadmin connecté, créez les administrateurs de boutique **depuis
le dashboard** (Back-office → Utilisateurs & Permissions).

### Étapes

1. Se connecter avec le compte superadmin
2. Ouvrir **Back-office** → module **Utilisateurs**
3. Remplir le formulaire :
   - **Nom complet** : nom de l'admin
   - **Email** : email professionnel
   - **Mot de passe** : 8+ caractères, lettres et chiffres
   - **Rôle** : sélectionner `ADMIN (Boutique)` (visible uniquement pour le superadmin)
   - **Boutiques attribuées** : cocher une ou plusieurs boutiques
4. Cliquer sur **Créer compte**

### Règles de gouvernance

- Seul le **superadmin** voit l'option `ADMIN (Boutique)` dans le sélecteur de rôle
- Un ADMIN ne peut créer que des `MANAGER` et `CASHIER`, jamais un autre `ADMIN`
- La création d'un `SUPERADMIN` via l'interface est **techniquement impossible** (refusée côté serveur)
- Chaque création est tracée dans le journal d'audit

### Répartition recommandée

| Rôle | Périmètre | Créé par |
|---|---|---|
| SUPERADMIN | Toutes les boutiques, abonnements, gouvernance | Script CLI / env |
| ADMIN | 1+ boutiques (catalog, commandes, équipe) | SUPERADMIN |
| MANAGER | 1 boutique (stock, ventes, supervision) | ADMIN / SUPERADMIN |
| CASHIER | Caisse / POS | ADMIN / MANAGER |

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

### Impossible de créer un ADMIN depuis le dashboard

**Cause** : L'utilisateur connecté n'est pas superadmin.

**Solution** : Se connecter avec le compte superadmin (créé à l'étape 1).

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