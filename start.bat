@echo off
cd /d "%~dp0"
title Print Shop Server
if not exist node_modules (
  echo Installing first-time dependencies...
  call npm install
)
start "" http://localhost:3000/admin
node server.js
pause
