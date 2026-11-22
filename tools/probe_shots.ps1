# Runs tools/probe.mjs against a dev server this script owns for the duration.
# Same shape as render_shots.ps1 (a process started over SSH dies with the session, and
# "Cannot find module playwright" is what happens when node is run from a checkout whose
# node_modules are not where the resolution starts). Run from inside the repo.
param([string]$Root = "C:\Users\aryan\ymca-agent\ymca-world", [int]$Port = 5173)
$ErrorActionPreference = "Continue"
Set-Location $Root
$log = Join-Path $Root "dev.log"
if (Test-Path $log) { Remove-Item $log -Force }
$cmd = "/c cd /d `"$Root`" && npm run dev -- --host 127.0.0.1 --port $Port > `"$log`" 2>&1"
$vite = Start-Process -FilePath "cmd.exe" -ArgumentList $cmd -WorkingDirectory $Root -WindowStyle Hidden -PassThru
$up = $false
foreach ($i in 1..80) {
    Start-Sleep -Milliseconds 500
    if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) { $up = $true; break }
}
if (-not $up) { Write-Output "FAILED: dev server never listened"; exit 1 }
Write-Output "dev server up on $Port"
$env:PROBE_URL = "http://127.0.0.1:$Port/?capture=1&dpr=1"
Push-Location (Join-Path $Root "tools")
node probe.mjs 2>&1
Pop-Location
try { Stop-Process -Id $vite.Id -Force -ErrorAction SilentlyContinue } catch {}
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*$Root*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
