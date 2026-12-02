@echo off
title Askworx local server
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
pause
