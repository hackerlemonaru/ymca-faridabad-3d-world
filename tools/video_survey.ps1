# Survey the campus footage: duration, resolution, whether it is a true 360/equirect video,
# and how many frames are worth extracting.
#
# Why this matters: several recordings are 360 footage and must be projected to a flat view
# with ffmpeg's v360 filter before anything can be measured from them. Treating an equirect
# frame as a normal photo is how wrong-side errors happen.
param(
    [string]$Dir = "C:\Users\aryan\Documents\campus-videos",
    [string]$Root = "C:\Users\aryan\ymca-agent"
)
$ErrorActionPreference = "Continue"
. (Join-Path $Root "env.ps1")
$out = Join-Path $Root "video-survey.txt"
if (Test-Path $out) { Remove-Item $out -Force }

$files = Get-ChildItem $Dir -Filter "*.MOV" | Sort-Object Name
Write-Host "found $($files.Count) videos"
$rows = @()

foreach ($f in $files) {
    # ffprobe: width, height, duration, and the projection metadata if any
    $j = & ffprobe -v quiet -print_format json -show_streams -show_format $f.FullName 2>$null | Out-String
    $info = $null
    try { $info = $j | ConvertFrom-Json } catch { }
    $v = $null
    if ($info) { $v = $info.streams | Where-Object { $_.codec_type -eq "video" } | Select-Object -First 1 }
    $dur = if ($info) { [double]$info.format.duration } else { 0 }
    $w = if ($v) { [int]$v.width } else { 0 }
    $h = if ($v) { [int]$v.height } else { 0 }
    # equirect footage is 2:1; that ratio is the tell
    $ratio = if ($h -gt 0) { [math]::Round($w / $h, 2) } else { 0 }
    $kind = if ($ratio -ge 1.95 -and $ratio -le 2.05) { "360 EQUIRECT" } else { "flat" }
    $rows += [pscustomobject]@{
        Name = $f.Name
        Min  = [math]::Round($dur / 60, 1)
        Size = "$w x $h"
        Kind = $kind
        MB   = [math]::Round($f.Length / 1MB, 0)
    }
}

$rows | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
$rows | Export-Csv -Path (Join-Path $Root "video-survey.csv") -NoTypeInformation
Write-Host "wrote $out / video-survey.csv"
