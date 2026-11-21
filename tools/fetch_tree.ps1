# Download a Poly Haven (CC0) tree and reduce it to something a browser can draw 96 times.
#
# The raw jacaranda_tree glTF is 3.86 MILLION triangles -- fine for a film frame, impossible
# for an open world where the same asset is instanced all over the campus. This script shows
# the pipeline: fetch, then use @gltf-transform/cli (meshoptimizer Simplify + WebP textures)
# to get to a game-ready asset, and report exactly what it cost.
param(
    [string]$Root = "C:\Users\aryan\ymca-agent",
    [string]$Asset = "jacaranda_tree",
    [string]$Res = "1k",
    [double]$Ratio = 0.01
)
$ErrorActionPreference = "Continue"
$work = Join-Path $Root "_trees\$Asset"
New-Item -ItemType Directory -Force -Path $work, (Join-Path $work "textures") | Out-Null
$base = "https://dl.polyhaven.org/file/ph-assets/Models/gltf/$Res/$Asset"

function Get-F([string]$url, [string]$out) {
    & curl.exe -s -S -L --fail -A "Mozilla/5.0" -o $out $url
    if ($LASTEXITCODE -ne 0) { Write-Host "  MISS $url"; return $false }
    Write-Host ("  got  {0} ({1:N0} KB)" -f (Split-Path $out -Leaf), ((Get-Item $out).Length/1KB))
    return $true
}

Write-Host "== fetching $Asset ($Res)"
$gltf = Join-Path $work "$Asset`_$Res.gltf"
if (-not (Get-F "$base/$Asset`_$Res.gltf" $gltf)) { exit 1 }

# the glTF references a .bin and a handful of textures; parse them out and fetch each
$json = Get-Content $gltf -Raw | ConvertFrom-Json
foreach ($b in $json.buffers) {
    if ($b.uri -and $b.uri -notlike "data:*") { Get-F "$base/$($b.uri)" (Join-Path $work $b.uri) | Out-Null }
}
# Textures are NOT served from the model folder -- the API publishes a separate "include"
# map with the real URL for every referenced file. Guessing the path 404s.
$files = & curl.exe -s -S -L --fail -A "Mozilla/5.0" "https://api.polyhaven.com/files/$Asset"
$meta = $files | ConvertFrom-Json
$inc = $meta.gltf.$Res.gltf.include
foreach ($rel in $inc.PSObject.Properties.Name) {
    $url = $inc.$rel.url
    if (-not $url) { continue }
    $dest = Join-Path $work ($rel -replace '/', '\')
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Get-F $url $dest | Out-Null
}

function Tris([string]$p) {
    $j = Get-Content $p -Raw | ConvertFrom-Json
    $t = 0
    foreach ($m in $j.meshes) {
        foreach ($pr in $m.primitives) {
            if ($pr.indices -ne $null) { $t += [int]($j.accessors[$pr.indices].count / 3) }
        }
    }
    return $t
}

$before = Tris $gltf
Write-Host ("== before: {0:N0} triangles" -f $before)

$out = Join-Path $work "$Asset`_opt.glb"
Set-Location (Join-Path $Root "ymca-world")
Write-Host "== simplify to $([math]::Round($Ratio*100))% + webp textures -> GLB"
& npx --yes gltf-transform optimize $gltf $out --simplify-ratio $Ratio --texture-compress webp `
      --texture-size 512 --compress false 2>&1 | Select-Object -Last 6

if (Test-Path $out) {
    $kb = (Get-Item $out).Length / 1KB
    Write-Host ("== after:  {0:N0} KB  ->  {1}" -f $kb, $out)
    # write a copy into the project so the world can load it
    $dest = Join-Path $Root "ymca-world\game-assets\props\trees\gulmohar\tree.glb"
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item $out $dest -Force
    Write-Host "== copied to $dest"
} else {
    Write-Host "== FAILED: no GLB produced"
    exit 1
}
