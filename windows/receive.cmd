@echo off
rem A deploy arrives here: the only thing the server's SSH key may run. The code comes in as a tar on stdin.
cd /d C:\jarvis || exit /b 1
%SystemRoot%\System32\tar.exe -xzf - || exit /b 1
powershell -NoProfile -ExecutionPolicy Bypass -File C:\jarvis\windows\update.ps1 < nul
exit /b %ERRORLEVEL%
