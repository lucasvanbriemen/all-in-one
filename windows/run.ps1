# Keeps Jarvis running. Started at login by the "Jarvis" task (update.ps1). Output goes to C:\jarvis\logs.
$root = Split-Path $PSScriptRoot
$log = "$root\logs\jarvis.log"
New-Item -ItemType Directory -Force "$root\logs" | Out-Null
$env:PYTHONUTF8 = "1"
Set-Location "$root\jarvis"

while ($true) {
  if ((Test-Path $log) -and (Get-Item $log).Length -gt 5MB) { Move-Item -Force $log "$log.old" }
  # Through cmd, because PowerShell 5 would write the log as UTF-16. The paths have no spaces.
  cmd /c "$root\jarvis\.venv\Scripts\python.exe -u main.py >> $log 2>&1"
  Start-Sleep 5
}
