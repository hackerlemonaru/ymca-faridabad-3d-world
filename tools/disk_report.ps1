# How much of the corner folder each installed tool takes, and what is left on the drive.
param(
    [string]$Root = "C:\Users\aryan\ymca-agent"
)
$drive = Get-PSDrive C
Write-Host ("free on C:  {0:N1} GB of {1:N1} GB" -f ($drive.Free/1GB), (($drive.Used + $drive.Free)/1GB))
Write-Host ""

$rows = @()
foreach ($sub in @("tools", "ymca-world", "_downloads")) {
    $path = Join-Path $Root $sub
    if (-not (Test-Path $path)) { continue }
    $mb = (Get-ChildItem $path -Recurse -File -ErrorAction SilentlyContinue |
           Measure-Object Length -Sum).Sum / 1MB
    $rows += [pscustomobject]@{ Item = $sub; MB = [math]::Round($mb, 0) }
}
foreach ($d in Get-ChildItem (Join-Path $Root "tools") -Directory -ErrorAction SilentlyContinue) {
    $mb = (Get-ChildItem $d.FullName -Recurse -File -ErrorAction SilentlyContinue |
           Measure-Object Length -Sum).Sum / 1MB
    $rows += [pscustomobject]@{ Item = "  tools\" + $d.Name; MB = [math]::Round($mb, 0) }
}
$total = (Get-ChildItem $Root -Recurse -File -ErrorAction SilentlyContinue |
          Measure-Object Length -Sum).Sum / 1MB
$rows += [pscustomobject]@{ Item = "TOTAL corner folder"; MB = [math]::Round($total, 0) }

$rows | Format-Table -AutoSize | Out-String -Width 60 | Write-Host

$pw = Join-Path $env:LOCALAPPDATA "ms-playwright"
if (Test-Path $pw) {
    $mb = (Get-ChildItem $pw -Recurse -File -ErrorAction SilentlyContinue |
           Measure-Object Length -Sum).Sum / 1MB
    Write-Host ("playwright browsers (user cache, outside the corner folder): {0:N0} MB" -f $mb)
}
