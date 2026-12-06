#!/usr/bin/env sh
# Daily backup of the database (add to cron:  0 2 * * * /path/deploy/backup.sh). Keeps 14 days. Copy /backups OFF the server too.
set -e
DIR=${BACKUP_DIR:-/backups}; mkdir -p "$DIR"
docker compose exec -T mongo mongodump --username "$APP_DB_USER" --password "$APP_DB_PASSWORD" --authenticationDatabase crms_business --db crms_business --archive --gzip > "$DIR/crms-$(date +%F).archive.gz"
find "$DIR" -name 'crms-*.archive.gz' -mtime +14 -delete
