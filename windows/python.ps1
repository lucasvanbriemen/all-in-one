# Prints the path of Python 3.11, or nothing. The py launcher is optional when installing Python, so also look
# in the folders it installs to.
$candidates = @("$env:LOCALAPPDATA\Programs\Python\Python311\python.exe", "$env:ProgramFiles\Python311\python.exe")
if ((Get-Command py -ErrorAction SilentlyContinue) -and ((& py --list) -match "3\.11")) {
  $candidates = @(& py -3.11 -c "import sys; print(sys.executable)") + $candidates
}
$candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
