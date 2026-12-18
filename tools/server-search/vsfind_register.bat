@echo off
rem vsfind:// link -> ServerSearch.ps1 (current user only, no admin needed)
set "PS1=%~dp0ServerSearch.ps1"
if not exist "%PS1%" (
  echo ServerSearch.ps1 not found next to this file.
  pause
  exit /b 1
)
reg add "HKCU\Software\Classes\vsfind" /ve /d "URL:Server Search" /f >nul
reg add "HKCU\Software\Classes\vsfind" /v "URL Protocol" /d "" /f >nul
reg add "HKCU\Software\Classes\vsfind\shell\open\command" /ve /d "powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File \"%PS1%\" \"%%1\"" /f >nul
if errorlevel 1 (
  echo Registration failed.
) else (
  echo Done. vsfind:// links now open the Server Search tool.
  echo If you move this folder, run this file again.
)
pause
