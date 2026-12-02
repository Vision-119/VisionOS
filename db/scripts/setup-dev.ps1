# 내 PC에서 한 번에: DB 시작 → 스키마 적용(Flyway) → (선택) 가짜 데이터
# 사용: powershell -ExecutionPolicy Bypass -File scripts\setup-dev.ps1 [-Seed]
param([switch]$Seed)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\_env.ps1"

Write-Host "1/3 DB 시작..." -ForegroundColor Cyan
docker compose up -d --wait db
if ($LASTEXITCODE -ne 0) { throw "DB 시작 실패. Docker Desktop이 켜져 있는지 확인하세요." }

Write-Host "2/3 스키마 적용 (Flyway migrate)..." -ForegroundColor Cyan
docker compose run --rm flyway migrate
if ($LASTEXITCODE -ne 0) { throw "마이그레이션 실패. 위 오류를 확인하세요." }

if ($Seed) {
  Write-Host "3/3 가짜 데이터 넣기..." -ForegroundColor Cyan
  & "$PSScriptRoot\seed-dev.ps1"
} else {
  Write-Host "3/3 가짜 데이터는 건너뜀 (-Seed 로 넣을 수 있음)" -ForegroundColor DarkGray
}

docker compose run --rm flyway info
Write-Host "완료. 접속: localhost:$($cfg['DB_PORT']) / DB $($cfg['DB_NAME'])" -ForegroundColor Green
