# Pull measurement frames out of every campus video.
#
# These recordings are 3840x2160 flat footage, not equirect, so no v360 reprojection is
# needed -- the "360 view" in the filenames means the camera pans around the building.
#
# Frames go out at 1280x720 JPEG: large enough to measure layout, positioning and proportion,
# small enough to move over the tunnel in bulk. When a specific detail needs measuring (a sign,
# a grille), re-extract that one frame at full 4K.
param(
    [string]$Dir = "C:\Users\aryan\Documents\campus-videos",
    [string]$Root = "C:\Users\aryan\ymca-agent",
    [int]$Every = 5,        # seconds between frames
    [int]$MaxPer = 40       # cap per video, so a 6-minute pan does not produce 300 frames
)
$ErrorActionPreference = "Continue"
. (Join-Path $Root "env.ps1")
$dest = Join-Path $Root "frames"
New-Item -ItemType Directory -Force -Path $dest | Out-Null

$vids = Get-ChildItem $Dir -Filter "*.MOV" | Sort-Object Name
$n = 0
foreach ($v in $vids) {
    $n++
    # short, filesystem-safe folder name: keep the leading clause of the description
    $slug = ($v.BaseName -replace "[^A-Za-z0-9]+", "-").Trim("-")
    if ($slug.Length -gt 48) { $slug = $slug.Substring(0, 48).Trim("-") }
    $outdir = Join-Path $dest $slug
    New-Item -ItemType Directory -Force -Path $outdir | Out-Null

    $have = @(Get-ChildItem $outdir -Filter "*.jpg" -ErrorAction SilentlyContinue).Count
    if ($have -gt 0) {
        Write-Host ("[{0}/{1}] {2}  -- {3} frames already" -f $n, $vids.Count, $slug, $have)
        continue
    }

    Write-Host ("[{0}/{1}] {2}" -f $n, $vids.Count, $slug)
    # fps=1/Every gives one frame per interval; scale keeps the aspect and caps the width
    & ffmpeg -hide_banner -loglevel error -i $v.FullName `
        -vf "fps=1/$Every,scale=1280:-2" -q:v 4 -frames:v $MaxPer `
        (Join-Path $outdir "f%03d.jpg") 2>&1 | Select-Object -First 3
    $made = @(Get-ChildItem $outdir -Filter "*.jpg").Count
    Write-Host "      $made frames"
}

$total = @(Get-ChildItem $dest -Recurse -Filter "*.jpg").Count
$mb = [math]::Round((Get-ChildItem $dest -Recurse -File | Measure-Object Length -Sum).Sum / 1MB, 1)
Write-Host ""
Write-Host "total: $total frames, $mb MB in $dest"
