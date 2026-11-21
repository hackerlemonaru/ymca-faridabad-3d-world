# Run the dev server and publish it on a public HTTPS URL, so the game can be played from
# anywhere while it is being worked on.
#
# Two processes, both detached from SSH (Windows kills the session's process tree):
#   1. Vite on 0.0.0.0:5173
#   2. `cloudflared tunnel --url http://localhost:5173` -- a quick tunnel, which prints a
#      https://<random>.trycloudflare.com address on stderr.
#
# The hostname is scraped out of the tunnel log and written to PUBLIC_URL.txt, because the
# quick-tunnel name is random on every start.
param(
    [string]$Root = "C:\Users\aryan\ymca-agent",
    [int]$Port = 5173
)
$ErrorActionPreference = "Continue"
$proj = Join-Path $Root "ymca-world"
Set-Location $proj

# ---------------------------------------------------------------- stop anything already up
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*$proj*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Get-Process cloudflared -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -like "*ymca-agent*" } |
    ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1

# ---------------------------------------------------------------- 1. vite
$devLog = Join-Path $Root "dev-server.log"
if (Test-Path $devLog) { Remove-Item $devLog -Force }
$cmd = "/c cd /d `"$proj`" && npm run dev > `"$devLog`" 2>&1"
Start-Process -FilePath "cmd.exe" -ArgumentList $cmd -WorkingDirectory $proj -WindowStyle Hidden | Out-Null

$up = $false
foreach ($i in 1..120) {
    Start-Sleep -Milliseconds 500
    if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) { $up = $true; break }
}
if (-not $up) {
    Write-Host "FAILED: vite never listened on $Port"
    if (Test-Path $devLog) { Get-Content $devLog -Tail 30 }
    exit 1
}
Write-Host "vite listening on $Port"

# confirm it actually serves the page before publishing it
try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/" -UseBasicParsing -TimeoutSec 20
    Write-Host "local check: HTTP $($r.StatusCode), $($r.Content.Length) bytes"
} catch {
    Write-Host "local check FAILED: $_"
    exit 1
}

# ---------------------------------------------------------------- 2. tunnel
$cf = Join-Path $Root "bin\cloudflared.exe"
if (-not (Test-Path $cf)) {
    Write-Host "cloudflared missing at $cf"
    exit 1
}
$cfLog = Join-Path $Root "tunnel.log"
if (Test-Path $cfLog) { Remove-Item $cfLog -Force }
# NOTE: no ">" redirection in -ArgumentList. Start-Process does not run a shell, so the
# redirect is passed to cloudflared as a literal argument and it exits immediately -- which
# reads as a 530 at Cloudflare with a healthy-looking local server. Use the redirect
# parameters, which Start-Process handles itself.
# --protocol http2 --edge-ip-version 4 is not cosmetic. With the Cloudflare WARP adapter
# present, cloudflared picks QUIC over the WARP IPv6 address and then never registers a
# tunnel connection: the process stays alive, the URL is issued, and every request to it
# returns HTTP 530. Forcing HTTP/2 over IPv4 connects.
$cfArgs = @("tunnel", "--url", "http://localhost:$Port", "--no-autoupdate",
            "--protocol", "http2", "--edge-ip-version", "4")
# (a comment cannot sit inside a backtick-continued command: backtick + blank line ends the
# statement and PowerShell then reads -ArgumentList as a new command.)
Start-Process -FilePath $cf -ArgumentList $cfArgs `
    -WorkingDirectory $Root -WindowStyle Hidden `
    -RedirectStandardError $cfLog `
    -RedirectStandardOutput (Join-Path $Root "tunnel.out.log") | Out-Null

# the URL appears in the log within a few seconds; poll for it
$public = $null
foreach ($i in 1..60) {
    Start-Sleep -Milliseconds 700
    if (Test-Path $cfLog) {
        $line = Select-String -Path $cfLog -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" -AllMatches |
                Select-Object -First 1
        if ($line) {
            $public = [regex]::Match($line.Line, "https://[a-z0-9-]+\.trycloudflare\.com").Value
            break
        }
    }
}
if (-not $public) {
    Write-Host "FAILED: no tunnel URL in $cfLog"
    if (Test-Path $cfLog) { Get-Content $cfLog -Tail 20 }
    exit 1
}

Set-Content -Path (Join-Path $Root "PUBLIC_URL.txt") -Value $public -Encoding ASCII
Write-Host ""
Write-Host "PUBLIC URL: $public"
