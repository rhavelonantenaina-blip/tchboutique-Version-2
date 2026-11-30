# Préparer le site sur InfinityFree

InfinityFree peut servir le site React compilé. L'API NestJS nécessite un
hébergement Node.js distinct et une connexion PostgreSQL privée ; elle ne peut
pas fonctionner sur l'offre gratuite InfinityFree. Les limitations de
persistance et de stockage décrites dans `DEPLOYMENT.md` doivent être corrigées
avant toute utilisation avec des données réelles.

Une fois l'API prête et son adresse HTTPS connue, produire les fichiers avec :

```bash
VITE_API_BASE_URL=https://api.example.com npm run build
```

Remplacer l'adresse d'exemple par l'adresse réelle, sans secret. Télécharger le
contenu de `frontend/dist/`, y compris `.htaccess`, dans le répertoire web
`htdocs` correspondant au site. Ne jamais y envoyer `.env`, le code serveur,
les sauvegardes ou les identifiants. Le fichier `.htaccess` permet d'ouvrir les
routes React directement et ne transforme pas les chemins `/api` en page HTML.

Configurer `APP_URL` sur le serveur API avec l'origine HTTPS exacte du site.
Tester CORS, connexion, déconnexion, navigation directe et cookies en conditions
réelles : un frontend et une API sur des domaines différents peuvent être
soumis au blocage des cookies tiers. Ne pas considérer le déploiement comme
validé tant que ces parcours ne fonctionnent pas dans un navigateur.
