@echo off
title PogePicks v1.14.1 - Website Server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Download the LTS version from https://nodejs.org/
  echo Install it, then launch this file again.
  pause
  exit /b 1
)
node "tools\launch.mjs"
if errorlevel 1 (
  echo.
  echo Check the error above. If an older PogePicks release is open, close its window first.
  pause
)
