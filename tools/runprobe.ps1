param([string]$Root="C:\Users\aryan\ymca-agent")
$ErrorActionPreference="Continue"
Set-Location (Join-Path $Root "ymca-world")
$log = Join-Path $Root "dev-server.log"
Remove-Item $log -Force -ErrorAction SilentlyContinue
Start-Process -FilePath "cmd.exe" -ArgumentList "/c cd /d `"$PWD`" && npm run dev > `"$log`" 2>&1" -WorkingDirectory $PWD -WindowStyle Hidden | Out-Null
foreach ($i in 1..80) { Start-Sleep -Milliseconds 500; if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) { break } }
& (Join-Path $Root "ymca-world\.venv\Scripts\python.exe") (Join-Path $Root "probe_pixels.py") 2>&1
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*ymca-world*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
