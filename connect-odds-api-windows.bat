@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Install the LTS release from https://nodejs.org/ first.
  pause
  exit /b 1
)
if not exist ".env" (
  copy /y ".env.example" ".env" >nul
  echo Created a new .env file from the template.
) else (
  echo Found an existing .env file. Your settings will not be overwritten.
)
echo.
echo In Notepad, paste your personal The Odds API key after ODDS_API_KEY=.
echo Save the file with Ctrl+S, then CLOSE Notepad to check the connection.
echo Don't share your key or commit your .env file to GitHub.
echo.
start /wait "" notepad.exe ".env"
echo.
echo Checking the API key without spending odds-request credits...
node "tools\check-odds-key.mjs"
if errorlevel 1 (
  echo.
  echo Fix the issue above and run this setup helper again.
) else (
  echo.
  echo Setup validated. To launch the dashboard, double-click start-windows.bat.
)
echo.
pause
endlocal
