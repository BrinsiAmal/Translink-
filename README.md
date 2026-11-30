# TransLink Tunisie (Node.js + React + PostgreSQL)

## Démarrage en local
```bash
npm run install:all
npm run db          # PostgreSQL via Docker (docker compose up -d db)
npm run dev         # API http://localhost:4000 + site http://localhost:5173
npm test            # 11 tests d'intégration (nécessite PostgreSQL)
```
Compte admin en développement : `admin@translink.local` / `Admin-Dev-12345!` (jamais créé par défaut en production).

## Production
Voir **OPERATIONS.md** (déploiement, montée en charge, sauvegardes, checklist de sécurité).
```bash
cp .env.example .env     # puis remplir JWT_SECRET, mots de passe, APP_ORIGINS
docker compose up -d --build
```

## Structure
```
server/src/   config · db (pool, transactions, migrations) · security · auth · storage · routes/
server/migrations/   schéma SQL versionné
server/test/         tests d'intégration
client/              React (Vite)
```
## Fonctions
Comptes client / transporteur · publication d'offres avec itinéraire · chat · badge « Profil vérifié » (CIN, permis, photo, société, numéro de série) validé par un admin · modération (suspension de compte) · journal d'audit.
