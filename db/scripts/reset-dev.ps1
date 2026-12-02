# 개발 PC 전용: DB를 통째로 지우고 처음부터 다시 만든다 (스키마 + 가짜 데이터).
# 사내 서버(APP_ENV=prod)에서는 실행 거부.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\_env.ps1"

if ($cfg['APP_ENV'] -ne 'dev') { throw "APP_ENV=$($cfg['APP_ENV']) — 초기화는 개발 PC에서만 됩니다." }

$answer = Read-Host "개발 DB를 전부 지웁니다. 계속하려면 RESET 입력"
if ($answer -ne 'RESET') { Write-Host "취소했습니다."; exit 0 }

docker compose down -v
& "$PSScriptRoot\setup-dev.ps1" -Seed
