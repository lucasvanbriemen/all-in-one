# One-time setup of the Jarvis PC, from an administrator's SSH session or PowerShell:
#   powershell -ExecutionPolicy Bypass -File C:\jarvis\windows\setup.ps1
# Safe to run again. See jarvis/README.md.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot
if (-not (Test-Path "$root\.env")) { throw "Create $root\.env first (see jarvis/README.md)." }

# Python 3.11: the newest that all the speech packages support.
if (-not (& "$PSScriptRoot\python.ps1")) {
  winget install --exact --id Python.Python.3.11 --silent --accept-package-agreements --accept-source-agreements
  if ($LASTEXITCODE -ne 0) { throw "Installing Python failed. Install Python 3.11 from python.org, then run this again." }
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

# Only Rails decides when the PC sleeps.
powercfg /hibernate on
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0

# Reachable over ZeroTier only.
Remove-NetFirewallRule -DisplayName "Jarvis" -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName "Jarvis" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4005 `
  -RemoteAddress 10.167.192.0/24 -Profile Any | Out-Null

# Outside the folders a deploy overwrites, so it never replaces itself while running.
New-Item -ItemType Directory -Force "$root\bin" | Out-Null
Copy-Item -Force "$PSScriptRoot\receive.cmd" "$root\bin\receive.cmd"

& "$PSScriptRoot\update.ps1"
Write-Output "Done. Jarvis starts whenever $env:USERNAME is logged in."
