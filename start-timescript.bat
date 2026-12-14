@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

title TimeScript Launcher
set "APP_TITLE=TimeScript"
set "APP_PORT=3000"
set "SKIP_UPDATE=0"
if /i "%~1"=="--no-update" set "SKIP_UPDATE=1"

echo.
echo  ============================================
echo    %APP_TITLE% launcher
echo  ============================================
echo.

rem ---------------------------------------------------------------
rem 1) Node.js and npm must be available
rem ---------------------------------------------------------------
where node >nul 2>&1
if errorlevel 1 goto :no_node
where npm >nul 2>&1
if errorlevel 1 goto :no_node

for /f "delims=" %%v in ('node --version 2^>nul') do set "NODE_VERSION=%%v"
echo  Node.js %NODE_VERSION% detected.

rem ---------------------------------------------------------------
rem 2) Required project files
rem ---------------------------------------------------------------
if not exist "package.json" (
    echo.
    echo  [ERROR] package.json is missing from:
    echo          %CD%
    echo  Download a fresh copy from GitHub and run this file again.
    goto :fail
)

rem ---------------------------------------------------------------
rem 3) Pull the latest version from GitHub
rem    Only runs for git clones with no local edits, so your work is
rem    never overwritten. Fails silently when offline.
rem ---------------------------------------------------------------
if "%SKIP_UPDATE%"=="1" goto :after_update
if not exist ".git" goto :after_update
where git >nul 2>&1
if errorlevel 1 goto :after_update
git remote get-url origin >nul 2>&1
if errorlevel 1 goto :after_update

set "DIRTY="
for /f "delims=" %%s in ('git status --porcelain 2^>nul') do set "DIRTY=1"
if defined DIRTY (
    echo  Local changes found - skipping auto-update.
    goto :after_update
)

echo  Checking GitHub for updates...
set "GIT_TERMINAL_PROMPT=0"
set "OLD_HEAD="
for /f "delims=" %%h in ('git rev-parse HEAD 2^>nul') do set "OLD_HEAD=%%h"

git fetch --quiet origin 2>nul
if errorlevel 1 (
    echo  Could not reach GitHub - starting the installed version.
    goto :after_update
)

git pull --ff-only --quiet 2>nul
if errorlevel 1 (
    echo  Auto-update skipped - local and remote versions diverged.
    goto :after_update
)

set "NEW_HEAD="
for /f "delims=" %%h in ('git rev-parse HEAD 2^>nul') do set "NEW_HEAD=%%h"
if /i not "%OLD_HEAD%"=="%NEW_HEAD%" (
    echo  Updated to the latest version.
    set "FORCE_INSTALL=1"
)

:after_update

rem ---------------------------------------------------------------
rem 4) Install dependencies when missing or when the lockfile changed
rem ---------------------------------------------------------------
set "NEED_INSTALL="
if defined FORCE_INSTALL set "NEED_INSTALL=1"
if not exist "node_modules" set "NEED_INSTALL=1"
if not exist "node_modules\vite" set "NEED_INSTALL=1"
if not exist "node_modules\tsx" set "NEED_INSTALL=1"
if not exist "node_modules\express" set "NEED_INSTALL=1"
if not exist "node_modules\@google\genai" set "NEED_INSTALL=1"

if exist "package-lock.json" (
    call :lock_hash "package-lock.json"
    set "SAVED_HASH="
    if exist "node_modules\.timescript-lock-hash" set /p SAVED_HASH=<"node_modules\.timescript-lock-hash"
    if /i not "!SAVED_HASH!"=="!LOCK_HASH!" set "NEED_INSTALL=1"
)

if defined NEED_INSTALL (
    echo.
    echo  Installing/updating dependencies. Please wait...
    call npm install --no-audit --no-fund
    if errorlevel 1 (
        echo.
        echo  [ERROR] npm install failed. Check the internet connection and try again.
        goto :fail
    )
    if exist "package-lock.json" (
        call :lock_hash "package-lock.json"
        > "node_modules\.timescript-lock-hash" echo !LOCK_HASH!
    )
    echo  Dependencies are ready.
) else (
    echo  Dependencies are up to date.
)

rem ---------------------------------------------------------------
rem 5) Start the server and open the browser
rem ---------------------------------------------------------------
netstat -ano | findstr /c:":%APP_PORT% " | findstr /c:"LISTENING" >nul
if not errorlevel 1 (
    echo  Server is already running on http://localhost:%APP_PORT%
    goto :open_browser
)

echo  Starting %APP_TITLE% server...
start "%APP_TITLE% Server" /min /d "%~dp0" cmd /k "npm run dev"

echo  Waiting for http://localhost:%APP_PORT% ...
set /a tries=0

:waitloop
netstat -ano | findstr /c:":%APP_PORT% " | findstr /c:"LISTENING" >nul
if not errorlevel 1 goto :open_browser
set /a tries+=1
if %tries% GEQ 45 (
    echo.
    echo  [ERROR] Server did not start in time.
    echo  Open the "%APP_TITLE% Server" window to see the error.
    goto :fail
)
ping -n 2 127.0.0.1 >nul
goto :waitloop

:open_browser
echo  Opening browser...
start "" "http://localhost:%APP_PORT%"
ping -n 3 127.0.0.1 >nul
exit /b 0

:no_node
echo.
echo  [ERROR] Node.js is not installed.
echo  %APP_TITLE% needs Node.js 20 or newer.
echo  Opening the download page for you...
start "" "https://nodejs.org/en/download"
echo  After installing Node.js, run this file again.
goto :fail

:lock_hash
rem %1 = file to hash, result stored in LOCK_HASH
set "LOCK_HASH="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%~1" SHA256 2^>nul') do (
    if not defined LOCK_HASH set "LOCK_HASH=%%H"
)
set "LOCK_HASH=%LOCK_HASH: =%"
exit /b 0

:fail
echo.
pause
exit /b 1
