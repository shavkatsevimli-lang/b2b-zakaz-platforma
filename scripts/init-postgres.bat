@echo off
setlocal

if "%~1"=="" (
  echo Usage: init-postgres.bat "C:\Path\To\psql.exe"
  exit /b 1
)

set PSQL=%~1
set ROOT=%~dp0..

echo Creating database if it does not exist...
"%PSQL%" -U postgres -h localhost -p 5432 -d postgres -c "SELECT 'CREATE DATABASE b2b_zakaz' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'b2b_zakaz')\gexec"
if errorlevel 1 exit /b 1

echo Applying app_state.sql...
"%PSQL%" -U postgres -h localhost -p 5432 -d b2b_zakaz -f "%ROOT%\database\app_state.sql"
if errorlevel 1 exit /b 1

echo Done.
