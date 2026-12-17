# Installs what changed and restarts Jarvis. Runs at the end of setup.ps1 and after every deploy.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot

function Invoke-Checked([string]$Exe, [string[]]$Arguments) {
  & $Exe @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Exe $Arguments failed ($LASTEXITCODE)" }
}

function Stop-Jarvis {
  foreach ($name in "Jarvis speaker", "Jarvis voice") { Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue }
  # Stopping a task can leave its Python running.
  Get-CimInstance Win32_Process |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and
      ($_.CommandLine -like "*$root\windows\run.ps1*" -or $_.CommandLine -like "*$root\*\.venv\*") } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

Stop-Jarvis
try {
  foreach ($app in "voice-server", "speaker") {
    $venv = "$root\$app\.venv"
    $python = "$venv\Scripts\python.exe"
    $stamp = "$venv\installed.txt"
    $wanted = (Get-FileHash "$root\$app\requirements.txt").Hash
    if ((Test-Path $stamp) -and (Get-Content $stamp) -eq $wanted) { continue }

    Write-Output "Installing packages for $app (the first time takes a while)..."
    if (-not (Test-Path $python)) {
      $base = & "$PSScriptRoot\python.ps1"
      if (-not $base) { throw "Python 3.11 isn't installed. Run setup.ps1 again." }
      Invoke-Checked $base @("-m", "venv", $venv)
    }
    if ($app -eq "voice-server") {
      # The CUDA build, in the version chatterbox-tts asks for.
      Invoke-Checked $python @("-m", "pip", "install", "torch==2.6.0", "torchaudio==2.6.0", "--index-url", "https://download.pytorch.org/whl/cu124")
    }
    Invoke-Checked $python @("-m", "pip", "install", "-r", "$root\$app\requirements.txt")
    Set-Content $stamp $wanted
  }
}
finally {
  # Also after a failed install: the old version is better than none.
  foreach ($name in "Jarvis voice", "Jarvis speaker") {
    if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) { Start-ScheduledTask -TaskName $name }
  }
}
Write-Output "Jarvis is up to date."
