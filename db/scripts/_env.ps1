# .env 를 읽어 $cfg 해시테이블로 돌려준다 (다른 스크립트가 . .\scripts\_env.ps1 로 불러 씀)
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
if (-not (Test-Path "$root\.env")) {
  throw ".env 파일이 없습니다. .env.example 을 복사해서 .env 로 만들고 비밀번호를 채우세요."
}
$cfg = @{}
Get-Content "$root\.env" -Encoding UTF8 | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') { $cfg[$matches[1]] = $matches[2] }
}
$container = 'visionos-db'
