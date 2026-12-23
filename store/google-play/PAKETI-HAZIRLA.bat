@echo off
chcp 65001 >nul
title Gece Yarisi - Google Play paketi
cd /d "%~dp0..\.."
set "BASH=%ProgramFiles%\Git\bin\bash.exe"
if not exist "%BASH%" set "BASH=%LocalAppData%\Programs\Git\bin\bash.exe"
if not exist "%BASH%" (
  echo Git Bash bulunamadi. https://git-scm.com adresinden Git kurup tekrar dene.
  pause
  exit /b 1
)
echo Paket hazirlaniyor, 10-20 dakika surebilir. Bu pencereyi kapatma.
echo.
"%BASH%" -lc "pnpm install && pnpm release:play"
if errorlevel 1 (
  echo.
  echo OLMADI. Yukaridaki son satirlarin ekran goruntusunu gonder.
  pause
  exit /b 1
)
echo.
echo HAZIR. Acilan klasordeki 1.0.0-3.aab dosyasini Play Console'a yukle.
start "" "%cd%\store\google-play\build"
pause
