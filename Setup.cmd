@echo off
setlocal
set "AIRE_NODE="
for /d %%D in ("%~dp0runtime\node\node-*") do if exist "%%~fD\node.exe" set "AIRE_NODE=%%~fD\node.exe"
if not defined AIRE_NODE (echo Portable Node.js is missing under runtime\node. See INSTALLATION.md. 1>&2 & exit /b 1)
"%AIRE_NODE%" "%~dp0scripts\aire.js" setup %*
exit /b %errorlevel%
