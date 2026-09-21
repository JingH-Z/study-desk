@echo off
cd /d "%~dp0.."
set "PATH=%CD%\.tools\node-v24.21.0-win-x64;%CD%\.tools\cargo\bin;%PATH%"
if exist "%CD%\.tools\cargo" set "CARGO_HOME=%CD%\.tools\cargo"
if exist "%CD%\.tools\rustup" set "RUSTUP_HOME=%CD%\.tools\rustup"
call npm run tauri build
