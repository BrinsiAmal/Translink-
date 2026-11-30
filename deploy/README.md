# Déploiement : pas à pas

## Une fois : préparer le serveur (VPS Ubuntu 24.04)
1. Depuis votre ordinateur : `scp deploy/setup-server.sh root@IP:/root/` puis `ssh root@IP`.
2. Sur le serveur : `bash setup-server.sh monadmin` (crée l'utilisateur, durcit SSH, pare-feu, fail2ban, Docker).
3. **Dans un autre terminal**, vérifiez : `ssh monadmin@IP`. Fermez la session root seulement après.

## DNS
Chez votre registrar : enregistrements **A** `translink.tn` et `www` vers l'IP du serveur.

## Déployer
```bash
# sur le serveur, connecté en monadmin
git clone <votre-depot> translink && cd translink      # ou copiez le dossier avec scp/rsync
cp .env.example .env && nano .env                      # DOMAIN, ACME_EMAIL, secrets (openssl rand -hex 32)
chmod 600 .env
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml logs -f      # Caddy obtient le certificat au premier accès
```

## Vérifier (depuis votre ordinateur)
`bash deploy/verify.sh translink.tn IP_DU_SERVEUR`

## Sauvegardes
`crontab -e` puis la ligne indiquée en tête de `deploy/backup.sh`. Copiez-les hors serveur et testez une restauration.

## Mettre à jour
```bash
git pull && docker compose -f docker-compose.prod.yml up -d --build
```
Les migrations de base s'appliquent toutes seules.

## Cloudflare (facultatif)
DNS en mode « proxy », SSL « Full (strict) », `TRUST_PROXY=2` dans `.env`, plages IP Cloudflare dans le `Caddyfile` (bloc commenté).
