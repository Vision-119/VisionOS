# 백업: backups\visionos_YYYYMMDD_HHMM.dump 로 저장 (vos_backup 읽기 전용 계정 사용)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\_env.ps1"

$stamp = Get-Date -Format 'yyyyMMdd_HHmm'
$name  = "$($cfg['DB_NAME'])_$stamp.dump"
New-Item -ItemType Directory -Force -Path "$root\backups" | Out-Null

docker exec -e PGPASSWORD=$($cfg['DB_BACKUP_PASSWORD']) $container `
  pg_dump -h 127.0.0.1 -U vos_backup -d ($cfg['DB_NAME']) -Fc -f "/tmp/$name"
if ($LASTEXITCODE -ne 0) { throw "pg_dump 실패" }
docker cp "${container}:/tmp/$name" "$root\backups\$name"
docker exec $container rm -f "/tmp/$name"

$size = [math]::Round((Get-Item "$root\backups\$name").Length / 1KB)
Write-Host "백업 완료: backups\$name ($size KB)" -ForegroundColor Green
