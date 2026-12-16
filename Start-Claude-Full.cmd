@echo off
setlocal
set "AIRE_NODE="
for /d %%D in ("%~dp0runtime\node\node-*") do if exist "%%~fD\node.exe" set "AIRE_NODE=%%~fD\node.exe"
if not defined AIRE_NODE (echo Node.js portatil ausente em runtime\node. 1>&2 & exit /b 1)
"%AIRE_NODE%" "%~dp0scripts\aire.js" start-claude-full %*
exit /b %errorlevel%