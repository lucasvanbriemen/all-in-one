# Keeps one of Jarvis's two programs running: run.ps1 voice-server server.py
# Started by the scheduled tasks from setup.ps1. Output goes to C:\jarvis\logs.
param([string]$App, [string]$Script)

$root = Split-Path $PSScriptRoot
$log = "$root\logs\$App.log"
New-Item -ItemType Directory -Force "$root\logs" | Out-Null
$env:PYTHONUTF8 = "1"
Set-Location "$root\$App"

while ($true) {
  if ((Test-Path $log) -and (Get-Item $log).Length -gt 5MB) { Move-Item -Force $log "$log.old" }
  # Through cmd, because PowerShell 5 would write the log as UTF-16. The paths have no spaces.
  cmd /c "$root\$App\.venv\Scripts\python.exe -u $Script >> $log 2>&1"
  Start-Sleep 5
}
