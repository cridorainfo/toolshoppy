@echo off
title ToolShoppy Print - keep this window open
cd /d "%~dp0app"
if not defined DATA_DIR set "DATA_DIR=%LOCALAPPDATA%\ToolShoppyPrint\data"
if not defined OPEN_BROWSER set "OPEN_BROWSER=1"
"%~dp0node\node.exe" server.js
if errorlevel 1 pause
