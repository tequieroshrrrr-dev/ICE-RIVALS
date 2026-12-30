@echo off
setlocal
title ICE Rival R76
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-ICE-Rival.ps1" -Mode Match %*
if errorlevel 1 pause





