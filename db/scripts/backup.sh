#!/usr/bin/env bash
# 사내 서버(Ubuntu)용 매일 백업. cron 예:  30 2 * * *  /opt/vision-os-db/scripts/backup.sh >> /var/log/visionos-backup.log 2>&1
# 1) vos_backup 계정으로 pg_dump  2) 서버 backups/ 에 저장  3) NAS 경로로 복사  4) 오래된 파일 정리
# 실패하면 종료 코드 1 → 나중에 텔레그램 알림을 붙일 자리.
set -euo pipefail
cd "$(dirname "$0")/.."

set -a; source .env; set +a
CONTAINER=visionos-db
STAMP=$(date +%Y%m%d_%H%M)
NAME="${DB_NAME}_${STAMP}.dump"
mkdir -p backups

docker exec -e PGPASSWORD="$DB_BACKUP_PASSWORD" "$CONTAINER" \
  pg_dump -h 127.0.0.1 -U vos_backup -d "$DB_NAME" -Fc -f "/tmp/$NAME"
docker cp "$CONTAINER:/tmp/$NAME" "backups/$NAME"
docker exec "$CONTAINER" rm -f "/tmp/$NAME"

# 빈 파일이면 실패로 본다
[ -s "backups/$NAME" ] || { echo "$(date) FAIL empty backup $NAME"; exit 1; }

if [ -n "${BACKUP_NAS_DIR:-}" ]; then
  cp "backups/$NAME" "$BACKUP_NAS_DIR/" || { echo "$(date) FAIL copy to NAS"; exit 1; }
fi

find backups -name "${DB_NAME}_*.dump" -mtime +"${BACKUP_KEEP_DAYS:-14}" -delete
echo "$(date) OK $NAME $(du -h "backups/$NAME" | cut -f1)"
