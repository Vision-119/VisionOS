# 개발 PC 전용: db\seed\dev_seed.sql (가짜 사람·사업) 넣기. APP_ENV=prod 이면 실행 거부.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\_env.ps1"

if ($cfg['APP_ENV'] -ne 'dev') {
  throw "APP_ENV=$($cfg['APP_ENV']) 입니다. 가짜 데이터는 개발 PC(APP_ENV=dev)에서만 넣을 수 있습니다."
}

docker cp "$root\db\seed\dev_seed.sql" "${container}:/tmp/dev_seed.sql"
docker exec $container psql -v ON_ERROR_STOP=1 -U ($cfg['DB_ADMIN_USER']) -d ($cfg['DB_NAME']) -f /tmp/dev_seed.sql
if ($LASTEXITCODE -ne 0) { throw "가짜 데이터 넣기 실패 (이미 넣었다면 reset-dev.ps1 후 다시)." }
docker exec $container rm -f /tmp/dev_seed.sql
Write-Host "가짜 데이터 넣기 완료" -ForegroundColor Green
