# Pull full-resolution frames at chosen timestamps from one video.
#
# The 1280x720 survey frames are for scanning a whole pan. Measurement needs the original
# 3840x2160 pixels -- a sign board's height above the ground cannot be read off a thumbnail.
#
#   $env:VIDEO = "building-with-bank...MOV"; $env:TIMES = "5,10,15"
param(
    [string]$Dir = "C:\Users\aryan\Documents\campus-videos",
    [string]$Root = "C:\Users\aryan\ymca-agent"
)
$ErrorActionPreference = "Continue"
. (Join-Path $Root "env.ps1")

$name = $env:VIDEO
$times = $env:TIMES
if (-not $name) { Write-Host "set VIDEO"; exit 1 }
if (-not $times) { $times = "5,10,15" }

$src = Get-ChildItem $Dir -Filter "*.MOV" |
       Where-Object { $_.Name -like "*$name*" } | Select-Object -First 1
if (-not $src) { Write-Host "no video matching $name"; exit 1 }

$slug = ($src.BaseName -replace "[^A-Za-z0-9]+", "-")
if ($slug.Length -gt 40) { $slug = $slug.Substring(0, 40).Trim("-") }
$out = Join-Path $Root "frames4k\$slug"
New-Item -ItemType Directory -Force -Path $out | Out-Null

Write-Host "video: $($src.Name)"
foreach ($t in ($times -split ',')) {
    $t = $t.Trim()
    $dest = Join-Path $out ("t{0:D3}.png" -f [int]$t)
    # -ss BEFORE -i seeks fast and accurately enough for a still
    & ffmpeg -hide_banner -loglevel error -ss $t -i $src.FullName -frames:v 1 $dest 2>&1 | Select-Object -First 2
    if (Test-Path $dest) {
        Write-Host ("  t={0}s -> {1} ({2:N0} KB)" -f $t, (Split-Path $dest -Leaf), ((Get-Item $dest).Length/1KB))
    } else {
        Write-Host "  t=$t FAILED"
    }
}
Write-Host "out: $out"
