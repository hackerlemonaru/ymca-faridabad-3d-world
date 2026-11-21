# What does the existing cloudflared service look like, and can we reuse its tunnel?
#
# The laptop already runs a healthy NAMED tunnel for SSH (laptop.aryandevv.space). A named
# tunnel is the right answer for serving the game too: it is permanent, not a random quick
# tunnel that dies, and -- crucially -- it already works where quick tunnels do not.
param(
    [string]$Root = "C:\Users\aryan\ymca-agent"
)
$ErrorActionPreference = "Continue"

Write-Host "--- service"
$svc = Get-CimInstance Win32_Service -Filter "Name='cloudflared'" -ErrorAction SilentlyContinue
if ($svc) {
    Write-Host "  state   : $($svc.State)"
    Write-Host "  path    : $($svc.PathName)"
    Write-Host "  account : $($svc.StartName)"
} else {
    Write-Host "  no cloudflared service"
}

Write-Host "--- credentials and config"
foreach ($dir in @("$env:USERPROFILE\.cloudflared", "C:\Windows\System32\config\systemprofile\.cloudflared", $Root)) {
    if (Test-Path $dir) {
        $files = Get-ChildItem $dir -Force -ErrorAction SilentlyContinue |
                 Where-Object { $_.Name -match "json|yml|yaml|pem" }
        if ($files) {
            Write-Host "  $dir"
            foreach ($f in $files) { Write-Host ("    {0,-34} {1,8:N0} bytes" -f $f.Name, $f.Length) }
        }
    }
}

Write-Host "--- running cloudflared processes"
Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" -ErrorAction SilentlyContinue |
    ForEach-Object { Write-Host "  pid $($_.ProcessId): $($_.CommandLine)" }

Write-Host "--- any accessible config.yml"
if (Test-Path "$env:USERPROFILE\.cloudflared\config.yml") {
    Get-Content "$env:USERPROFILE\.cloudflared\config.yml" | Write-Host
}
