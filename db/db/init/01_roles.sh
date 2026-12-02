#!/bin/bash
# 빈 DB를 처음 만들 때 한 번만 실행된다 (docker-entrypoint-initdb.d).
# 앱 · 작업 서버 · 백업 계정을 만든다. 권한(GRANT)은 Flyway V3 에서 준다.
# 비밀번호는 .env 에서만 온다. 이 파일에 비밀번호를 쓰지 않는다.
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_pw="$DB_APP_PASSWORD" \
  -v worker_pw="$DB_WORKER_PASSWORD" \
  -v backup_pw="$DB_BACKUP_PASSWORD" <<'SQL'
CREATE ROLE vos_app    LOGIN PASSWORD :'app_pw';
CREATE ROLE vos_worker LOGIN PASSWORD :'worker_pw';
CREATE ROLE vos_backup LOGIN PASSWORD :'backup_pw';
SQL
