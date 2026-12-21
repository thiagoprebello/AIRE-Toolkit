@echo off
setlocal
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install.ps1" %*
set "AIRE_EXIT=%errorlevel%"
if "%~1"=="" pause
exit /b %AIRE_EXIT%
