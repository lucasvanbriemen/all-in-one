# Installs what changed and restarts Jarvis. Runs at the end of setup.ps1 and after every deploy.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot
$venv = "$root\jarvis\.venv"
$python = "$venv\Scripts\python.exe"

function Invoke-Checked([string]$Exe, [string[]]$Arguments) {
  & $Exe @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Exe $Arguments failed ($LASTEXITCODE)" }
}

# "Jarvis voice" and "Jarvis speaker" are from when Jarvis was two programs.
foreach ($name in "Jarvis", "Jarvis voice", "Jarvis speaker") {
  Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
}
# Stopping a task can leave its Python running.
Get-CimInstance Win32_Process |
  Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and
    ($_.CommandLine -like "*$root\windows\run.ps1*" -or $_.CommandLine -like "*$root\*\.venv\*") } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

try {
  $stamp = "$venv\installed.txt"
  $wanted = (Get-FileHash "$root\jarvis\requirements.txt").Hash
  if (-not ((Test-Path $stamp) -and (Get-Content $stamp) -eq $wanted)) {
    Write-Output "Installing packages (the first time takes a while)..."
    if (-not (Test-Path $python)) {
      $base = & "$PSScriptRoot\python.ps1"
      if (-not $base) { throw "Python 3.11 isn't installed. Run setup.ps1 again." }
      Invoke-Checked $base @("-m", "venv", $venv)
    }
    # The CUDA build, in the version chatterbox-tts asks for.
    Invoke-Checked $python @("-m", "pip", "install", "torch==2.6.0", "torchaudio==2.6.0", "--index-url", "https://download.pytorch.org/whl/cu124")
    Invoke-Checked $python @("-m", "pip", "install", "-r", "$root\jarvis\requirements.txt")
    Set-Content $stamp $wanted
  }
}
finally {
  # Also after a failed install: the old version is better than none.
  # In the logged-in session, because that's where the microphone and speaker are.
  $user = "$env:COMPUTERNAME\$env:USERNAME"
  $action = New-ScheduledTaskAction -Execute "conhost.exe" `
    -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File $root\windows\run.ps1"
  Register-ScheduledTask -Force -TaskName "Jarvis" -Action $action `
    -Principal (New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited) `
    -Settings (New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries) `
    -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $user) | Out-Null
  Start-ScheduledTask -TaskName "Jarvis"
}
Write-Output "Jarvis is up to date."
