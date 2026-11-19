# Start the dev server, run the boot probe against it, then stop the server.
# Same lifecycle rule as render_shots.ps1: the server exists only for this SSH session.
param(
    [string]$Root = "C:\Users\aryan\ymca-agent\ymca-world",
    [int]$Port = 5173
)
$ErrorActionPreference = "Continue"
Set-Location $Root

$log = Join-Path $Root "dev2.log"
if (Test-Path $log) { Remove-Item $log -Force }
$cmd = "/c cd /d `"$Root`" && npm run dev > `"$log`" 2>&1"
$vite = Start-Process -FilePath "cmd.exe" -ArgumentList $cmd -WorkingDirectory $Root `
        -WindowStyle Hidden -PassThru

$up = $false
foreach ($i in 1..80) {
    Start-Sleep -Milliseconds 500
    if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
        $up = $true; break
    }
}
if (-not $up) {
    Write-Output "FAILED: dev server never listened"
    if (Test-Path $log) { Get-Content $log -Tail 40 }
    exit 1
}
Write-Output "dev server up on $Port"

& (Join-Path $Root ".venv\Scripts\python.exe") (Join-Path $Root "..\boot_probe.py") 2>&1

try { Stop-Process -Id $vite.Id -Force -ErrorAction SilentlyContinue } catch {}
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*$Root*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
