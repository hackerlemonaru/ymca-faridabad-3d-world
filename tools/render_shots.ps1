# Run a capture pass on the laptop, owning the dev server for the duration.
#
# Why this exists: a process started over SSH dies when that SSH session ends, because
# Windows sshd puts the session in a job object. So rather than trying to keep Vite alive
# between commands, this script starts it, waits for the port, runs the capture, and stops
# it again -- all inside one SSH session. Costs ~8 s per pass and leaves nothing behind.
#
#     python3 tools/laptop.py --file tools/render_shots.ps1                        # all shots
#     python3 tools/laptop.py --file tools/render_shots.ps1 -- --only v13-bank-front
# Configuration comes from environment variables, not parameters: this script is invoked
# through cmd.exe, and cmd happily mangles switch-style arguments before PowerShell ever
# sees them (worse, a stray value lands in $Root and the whole run dies). Env vars cannot
# be misbound.
#   SHOT_ONLY  - substring filter, e.g. "v13-bank-front"
#   SHOT_FAST  - "1" for the low-res checkpoint pass
param(
    [string]$Root = "C:\Users\aryan\ymca-agent\ymca-world",
    [int]$Port = 5173
)
$Only = $env:SHOT_ONLY
# SHOT_ROOT lets a pass run against a DIFFERENT checkout - used to render an older
# revision next to the current one for a true visual A/B.
$ShotRoot = if ($env:SHOT_ROOT) { $env:SHOT_ROOT } else { $Root }
$Fast = ($env:SHOT_FAST -eq "1")

$ErrorActionPreference = "Continue"
Set-Location $Root

$log = Join-Path $Root "dev.log"
if (Test-Path $log) { Remove-Item $log -Force }

# ---- 1. start vite in its own process group
$cmd = "/c cd /d `"$ShotRoot`" && npm run dev > `"$log`" 2>&1"
$vite = Start-Process -FilePath "cmd.exe" -ArgumentList $cmd -WorkingDirectory $Root `
        -WindowStyle Hidden -PassThru

# ---- 2. wait for the listener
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

# ---- 3. capture
$py = Join-Path $Root ".venv\Scripts\python.exe"
$env:CI_GPU = "1"
# HARDWARE_GL=0 forces the software rasteriser. Needed in practice: Chrome headless +
# ANGLE/D3D11 on this Radeon refuses to create a WebGL context at all (it demands
# OES_packed_depth_stencil, then blocks the page after repeated context loss).
$env:HARDWARE_GL = if ($env:HARDWARE_GL) { $env:HARDWARE_GL } else { "1" }
if ($Fast) { $env:FAST = "1" }
$shots = Join-Path $ShotRoot "tools\local_shots.py"
# SHOT_DPR: the capture resolution. 2 matches a retina panel; 1 is for software
# rasterisation, which is ~8x slower per pixel and cannot afford 2x.
$Dpr = if ($env:SHOT_DPR) { $env:SHOT_DPR } else { "2" }
$args = @($shots, "--url", "http://127.0.0.1:$Port/?capture=1&dpr=$Dpr")
if ($Only) { $args += @("--only", $Only) }

& $py @args 2>&1
$code = $LASTEXITCODE
Write-Output "capture exit: $code"

# ---- 4. always stop vite, whatever happened above
try { Stop-Process -Id $vite.Id -Force -ErrorAction SilentlyContinue } catch {}
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*$Root*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
exit $code
