# 복구
#   복구 시험 (기본, 안전):  scripts\restore.ps1 -File backups\visionos_20261201_1300.dump
#       → visionos_restore_test 라는 별도 DB에 풀고 표 개수·사업 수를 보여 준 뒤 지운다. 원본 DB는 건드리지 않음.
#   실제 교체 (위험):        scripts\restore.ps1 -File ... -Replace
#       → 지금 DB를 지우고 백업으로 바꾼다. REPLACE 를 직접 입력해야 실행.
param(
  [Parameter(Mandatory = $true)][string]$File,
  [switch]$Replace
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\_env.ps1"

if (-not (Test-Path $File)) { throw "백업 파일이 없습니다: $File" }
$admin = ($cfg['DB_ADMIN_USER'])
$main  = ($cfg['DB_NAME'])
$target = if ($Replace) { $main } else { "${main}_restore_test" }

if ($Replace) {
  Write-Host "지금 DB '$main' 을(를) 지우고 '$File' 로 바꿉니다. 접속 중인 앱은 끊깁니다." -ForegroundColor Yellow
  $answer = Read-Host "계속하려면 REPLACE 입력"
  if ($answer -ne 'REPLACE') { Write-Host "취소했습니다."; exit 0 }
}

docker cp $File "${container}:/tmp/restore.dump"
docker exec $container psql -v ON_ERROR_STOP=1 -U $admin -d postgres `
  -c "DROP DATABASE IF EXISTS $target WITH (FORCE);" -c "CREATE DATABASE $target OWNER $admin;"
docker exec $container pg_restore -U $admin -d $target --exit-on-error /tmp/restore.dump
if ($LASTEXITCODE -ne 0) { throw "pg_restore 실패" }
docker exec $container rm -f /tmp/restore.dump

$check = docker exec $container psql -U $admin -d $target -tA -c `
  "select (select count(*) from information_schema.tables where table_schema='public') || ' tables, ' || (select count(*) from project) || ' projects, flyway v' || coalesce((select max(version) from flyway_schema_history where success),'?')"
Write-Host "복구 결과 ($target): $check" -ForegroundColor Green

if (-not $Replace) {
  docker exec $container psql -U $admin -d postgres -c "DROP DATABASE $target WITH (FORCE);" | Out-Null
  Write-Host "복구 시험 통과 — 시험용 DB는 지웠습니다." -ForegroundColor Green
}
