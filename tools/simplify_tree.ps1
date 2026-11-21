# Take the raw Poly Haven tree and make it drawable: weld, simplify, downsize textures, pack.
#
# `gltf-transform optimize` reported success but left the asset at 146 MB -- its simplify step
# skipped quietly, so the triangle count never came down. Running the transforms explicitly
# makes each reduction visible and measurable.
param(
    [string]$Root = "C:\Users\aryan\ymca-agent",
    [string]$Name = "jacaranda_tree",
    [double]$Ratio = 0.004,       # 3.86M tris -> ~15k, about right for a campus tree
    [double]$ErrTol = 0.02,       # let collapsed edges deviate 2% before rejecting
    [int]$TexSize = 512
)
$ErrorActionPreference = "Continue"
$W = Join-Path $Root "_trees\$Name"
$src = Join-Path $W "$Name`_1k.gltf"
if (-not (Test-Path $src)) { Write-Host "missing $src"; exit 1 }
Set-Location (Join-Path $Root "ymca-world")

function Step([string]$label, [scriptblock]$body) {
    Write-Host "-- $label"
    & $body 2>&1 | Where-Object { $_ -match "info|error|Error" } | Select-Object -Last 2
}

# 1. weld: merge duplicate vertices so simplify has actual edges to collapse
$t1 = Join-Path $W "s1_weld.glb"
Step "weld" { npx --yes gltf-transform weld $src $t1 }

# 2. simplify: the real reduction
$t2 = Join-Path $W "s2_simplify.glb"
Step "simplify" { npx --yes gltf-transform simplify $t1 $t2 --ratio $Ratio --error $ErrTol }

# 3. textures: a tree seen from 30 m does not need 1k maps
$t3 = Join-Path $W "s3_resize.glb"
Step "resize textures" { npx --yes gltf-transform resize $t2 $t3 --width $TexSize --height $TexSize }

# 4. pack: one self-contained GLB, textures as WebP
$final = Join-Path $W "$Name`_game.glb"
Step "webp + glb" { npx --yes gltf-transform webp $t3 $final --quality 80 }

if (-not (Test-Path $final)) { Write-Host "FAILED"; exit 1 }

# 5. report what it actually cost
Set-Location $Root
$py = Join-Path $Root "ymca-world\.venv\Scripts\python.exe"
$code = @'
import sys, trimesh
a = trimesh.load(sys.argv[1], force="scene")
b = trimesh.load(sys.argv[2], force="scene")
def tris(s):
    return sum(len(g.faces) for g in s.geometry.values())
def verts(s):
    return sum(len(g.vertices) for g in s.geometry.values())
print(f"   triangles {tris(a):>9,}  ->  {tris(b):>8,}")
print(f"   vertices  {verts(a):>9,}  ->  {verts(b):>8,}")
print(f"   bounds    {b.bounds.round(2).tolist()}")
'@
$tmp = Join-Path $W "report.py"
Set-Content -Path $tmp -Value $code -Encoding ASCII
& $py $tmp $src $final 2>&1 | Out-String | Write-Host
Write-Host ("   size      {0:N0} MB  ->  {1:N1} MB" -f ((Get-Item $src).Length/1MB), ((Get-Item $final).Length/1MB))

$dest = Join-Path $Root "ymca-world\game-assets\props\trees\gulmohar\tree.glb"
Copy-Item $final $dest -Force
Write-Host "== installed to $dest"
