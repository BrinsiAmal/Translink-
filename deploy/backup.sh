#!/usr/bin/env bash
# Sauvegarde quotidienne de PostgreSQL (compressée), conservée 14 jours.
# À lancer depuis le dossier du projet sur le serveur. Exemple de cron (tous les jours à 3 h) :
#   0 3 * * * cd /home/<user>/translink && bash deploy/backup.sh >> /var/log/translink-backup.log 2>&1
# IMPORTANT : copiez aussi ces sauvegardes HORS du serveur (rclone, rsync, stockage S3) et testez une restauration.
set -euo pipefail
DIR="${BACKUP_DIR:-$HOME/backups}"
mkdir -p "$DIR"; chmod 700 "$DIR"
FILE="$DIR/translink-$(date +%F-%H%M).sql.gz"
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U postgres --no-owner translink | gzip > "$FILE"
[[ -s "$FILE" ]] || { echo "Sauvegarde vide : échec"; rm -f "$FILE"; exit 1; }
find "$DIR" -name 'translink-*.sql.gz' -mtime +14 -delete
echo "$(date -Is) sauvegarde OK : $FILE ($(du -h "$FILE" | cut -f1))"
# Restauration : gunzip -c fichier.sql.gz | docker compose -f docker-compose.prod.yml exec -T db psql -U postgres translink
