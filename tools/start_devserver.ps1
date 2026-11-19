# Start the Vite dev server on the laptop, detached from the SSH session.
#
# Windows kills a child process tree when its SSH session closes, so `start /b npm run dev`
# launched over SSH dies the moment the command returns. Start-Process with a hidden window
# breaks out of that tree and the server survives.
#
# Run through the runner so it lands in the corner folder:
#     python3 tools/laptop.py --file tools/start_devserver.ps1
param(
    [string]$Root = "C:\Users\aryan\ymca-agent\ymca-world",
    [int]$Port = 5173
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $Root)) { Write-Error "project folder not found: $Root"; exit 1 }

$log = Join-Path $Root "dev.log"
if (Test-Path $log) { Remove-Item $log -Force }

$cmd = "/c cd /d `"$Root`" && npm run dev > `"$log`" 2>&1"
Start-Process -FilePath "cmd.exe" -ArgumentList $cmd -WorkingDirectory $Root -WindowStyle Hidden

# wait for the listener rather than guessing a sleep duration
$ok = $false
foreach ($i in 1..60) {
    Start-Sleep -Milliseconds 700
    $hit = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if ($hit) { $ok = $true; break }
}
if ($ok) {
    Write-Output "dev server listening on $Port"
    if (Test-Path $log) { Get-Content $log -Tail 8 }
} else {
    Write-Output "dev server did NOT start; log:"
    if (Test-Path $log) { Get-Content $log -Tail 30 }
    exit 1
}
