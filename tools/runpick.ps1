$ErrorActionPreference = 'Continue'
Set-Location C:\Users\aryan\ymca-agent\ymca-world
$py = 'C:\Users\aryan\ymca-agent\ymca-world\.venv\Scripts\python.exe'
$env:VITE_HMR_HOST = ''
Start-Process -FilePath 'cmd.exe' -ArgumentList '/c','npm run dev > dev-server.log 2>&1' -WindowStyle Hidden
for ($i = 0; $i -lt 90; $i++) {
  Start-Sleep -Seconds 2
  $r = Test-NetConnection -ComputerName 127.0.0.1 -Port 5173 -InformationLevel Quiet -WarningAction SilentlyContinue
  if ($r) { break }
}
$pos = $env:PICK_POS
$look = $env:PICK_LOOK
$out = $env:PICK_OUT
if ($pos) { $env:PICK_POS = $pos }
if ($look) { $env:PICK_LOOK = $look }
& $py (Join-Path 'C:\Users\aryan\ymca-agent' 'pick_pixels.py')
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force
