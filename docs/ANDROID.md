# Build Android — TechBoutique

Application React/Vite empaquetée en app native Android via **Capacitor**.
L'app charge le frontend buildé (`frontend/dist`) et appelle le backend NestJS
via `VITE_API_BASE_URL` (HTTPS en production).

## Prérequis

- Node.js 20+
- Android Studio (SDK 34+, JDK 17)
- `npm install` (déjà fait à la racine)

## 1. Configurer l'URL du backend

Copier `.env.mobile.example` vers `.env.mobile` et renseigner l'URL HTTPS du
backend NestJS déployé (doit être autorisée dans le CORS `APP_URL` du serveur) :

```bash
cp .env.mobile.example .env.mobile
# Laisser l’URL Vercel, ou la remplacer par votre domaine Vercel de production.
```

## 2. Générer le projet Android (une fois)

```bash
npx cap add android
```

Le dossier `android/` fait partie du projet et doit être versionné. Les sorties de build,
le keystore et `keystore.properties` restent exclus du dépôt.

## 3. Build + synchronisation

```bash
# Build web avec l'URL mobile, puis copie dans le projet Android
npm run android:sync
```

## Synchroniser web et Android

Les deux applications utilisent le même frontend React, les mêmes types partagés
et la même API. À chaque mise à jour, lancez la commande unique ci-dessous avec
l’URL HTTPS de l’API de production :

```bash
VITE_API_BASE_URL="https://tchboutique-version-2-9rci.vercel.app" npm run sync:clients
```

Elle reconstruit le web puis copie la même version fonctionnelle dans Android.
L’API autorise explicitement l’origine sécurisée Capacitor (`https://localhost`),
sans ouvrir le CORS à tous les domaines.

## 4. Ouvrir dans Android Studio

```bash
npm run android:open
```

## 5. Signature release (AAB pour Play Store)

### Créer un keystore (une seule fois, à conserver hors du repo)

```bash
keytool -genkey -v -keystore techboutique-release.keystore \
  -alias techboutique -keyalg RSA -keysize 2048 -validity 10000
```

### Configurer Gradle

Créer `android/keystore.properties` (ne pas committer) :

```properties
storeFile=../techboutique-release.keystore
storePassword=********
keyAlias=techboutique
keyPassword=********
```

Puis dans `android/app/build.gradle`, ajouter avant `android {` :

```gradle
def keystorePropertiesFile = rootProject.file("keystore.properties")
def keystoreProperties = new Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}
```

Et dans `android { ... }` :

```gradle
    signingConfigs {
        release {
            if (keystorePropertiesFile.exists()) {
                storeFile file(keystoreProperties['storeFile'])
                storePassword keystoreProperties['storePassword']
                keyAlias keystoreProperties['keyAlias']
                keyPassword keystoreProperties['keyPassword']
            }
        }
    }
    buildTypes {
        release {
            signingConfig keystorePropertiesFile.exists() ? signingConfigs.release : signingConfigs.debug
            minifyEnabled true
            shrinkResources true
        }
    }
```

### Produire les artefacts

```bash
# APK signé (distribution directe / tests)
npm run android:build
# → android/app/build/outputs/apk/release/app-release.apk

# Android App Bundle (AAB) pour Google Play
npm run android:bundle
# → android/app/build/outputs/bundle/release/app-release.aab
```

## 6. Google Play

1. Créer la fiche Play Console (icône 512×512, feature graphic 1024×500, captures).
2. Uploader `app-release.aab`.
3. Configurer `versionCode` / `versionName` dans `android/app/build.gradle`.
4. Politique de confidentialité + Data Safety (l'app collecte : commandes, livraison, téléphone).

## Notes

- Les keystores et `keystore.properties` ne doivent **jamais** être commités. Une release
  échoue volontairement si ces éléments sont absents : un APK release signé avec la clé debug
  ne doit jamais être distribué.
- Le mode hors-ligne POS côté app mobile (file d'attente + sync) reste à intégrer
  dans le frontend (PWA/IndexedDB) — le backend POS est déjà prêt.
