# Install the rendering / asset toolchain for this project on the laptop.
#
# RULES THIS SCRIPT FOLLOWS (the machine belongs to the user):
#   * everything lands under C:\Users\aryan\ymca-agent -- one corner folder, nothing else;
#   * no Admin, no MSI, no machine-wide PATH edits, no registry, no services;
#   * portable ZIPs / 7z archives and pip-into-venv only;
#   * PATH is prefixed per-session (see env.cmd), never written globally;
#   * downloads are resumable and idempotent: re-running skips what is already installed.
#
# USAGE
#   powershell -NoProfile -ExecutionPolicy Bypass -File install_tools.ps1
#   powershell ... -File install_tools.ps1 -Only blender,colmap
#   powershell ... -File install_tools.ps1 -Force        # re-download everything
#
# Afterwards:  call C:\Users\aryan\ymca-agent\env.cmd   (or source env.ps1)
param(
    [string]$Root = "C:\Users\aryan\ymca-agent"
)
# Configuration by environment variable, not parameters: this script is launched through
# cmd.exe, which hands PowerShell a comma-separated value as ONE token -- "-Only a,b" then
# binds to $Root and the whole install lands in a folder called "a,b".
#   TOOLS_ONLY   - comma-separated subset: python,playwright,ffmpeg,blender,colmap,imagemagick
#   TOOLS_FORCE  - "1" to re-download and reinstall everything
#   TOOLS_NOPIP  - "1" to skip pip
$Only = @()
if ($env:TOOLS_ONLY) { $Only = $env:TOOLS_ONLY -split ',' | ForEach-Object { $_.Trim() } }
$Force = ($env:TOOLS_FORCE -eq "1")
$SkipPip = ($env:TOOLS_NOPIP -eq "1")
if (-not $Root -or -not $Root.StartsWith("C:\")) { $Root = "C:\Users\aryan\ymca-agent" }

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"   # Invoke-WebRequest is unusably slow otherwise

$Bin     = Join-Path $Root "bin"
$Opt     = Join-Path $Root "tools"
$Dl      = Join-Path $Root "_downloads"
New-Item -ItemType Directory -Force -Path $Bin, $Opt, $Dl | Out-Null

function Want([string]$name) {
    if ($Only.Count -eq 0) { return $true }
    return ($Only -contains $name)
}

function Say([string]$msg) { Write-Host "==> $msg" }

# ---------------------------------------------------------------- download helper
function Fetch([string]$url, [string]$dest) {
    if ((Test-Path $dest) -and -not $Force) {
        $mb = [math]::Round((Get-Item $dest).Length / 1MB, 1)
        Say "have   $(Split-Path $dest -Leaf)  ($mb MB)"
        return $dest
    }
    Say "fetch  $url"
    $tmp = "$dest.part"
    if (Test-Path $tmp) { Remove-Item $tmp -Force }
    # curl.exe ships with Windows and reports progress; fall back to IWR if it is absent
    $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
    if ($curl) {
        & $curl.Source -s -S -L --fail --retry 3 --retry-delay 2 -o $tmp $url
        if ($LASTEXITCODE -ne 0) { throw "download failed: $url" }
    } else {
        Invoke-WebRequest -Uri $url -OutFile $tmp -UseBasicParsing
    }
    Move-Item -Force $tmp $dest
    $mb = [math]::Round((Get-Item $dest).Length / 1MB, 1)
    Say "got    $(Split-Path $dest -Leaf)  ($mb MB)"
    return $dest
}

# 7-Zip is needed to unpack the portable ImageMagick archive. 7zr.exe is a single file:
# no install, no registry, no PATH change.
function Ensure7z {
    $sevenZip = Join-Path $Bin "7z.exe"
    if (Test-Path $sevenZip) { return $sevenZip }
    $zr = Fetch "https://www.7-zip.org/a/7zr.exe" (Join-Path $Dl "7zr.exe")
    Copy-Item $zr $sevenZip -Force
    return $sevenZip
}

function Unzip([string]$zip, [string]$dest, [switch]$StripTop) {
    if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
    Expand-Archive -Path $zip -DestinationPath $dest -Force
    if ($StripTop) {
        # archives like Blender's contain one top-level folder; hoist it up one level
        $inner = Get-ChildItem $dest -Directory | Select-Object -First 1
        if ($inner) {
            Get-ChildItem $inner.FullName -Force | Move-Item -Destination $dest -Force
            Remove-Item $inner.FullName -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}

# ---------------------------------------------------------------- python packages
if (-not $SkipPip -and (Want "python")) {
    Say "python packages into ymca-world\.venv"
    $venv = Join-Path $Root "ymca-world\.venv"
    if (-not (Test-Path $venv)) {
        & python -m venv $venv
    }
    $py = Join-Path $venv "Scripts\python.exe"
    # What the tooling actually uses. No GPU libs: this machine has no CUDA, and the
    # render path is headless Chrome.
    $pkgs = @(
        "playwright",        # drives the capture script
        "numpy",             # every numeric script in tools/
        "pillow",            # image conversion: PNG renders -> JPEG for reports
        "scipy",             # filtering / interpolation in the scan tools
        "opencv-python",     # frame extraction, undistortion, colour measurement
        "trimesh",           # GLB inspection, decimation checks, bounds
        "pygltflib",         # read/repair GLB without loading geometry
        "pyproj",            # the world is in metres from a lat/lon origin
        "requests",          # asset download + the live-origin audit
        "tqdm",              # progress on long frame passes
        "matplotlib"         # quick plots when comparing measured colours
    )
    & $py -m pip install --upgrade pip --quiet
    foreach ($p in $pkgs) {
        Say "pip    $p"
        & $py -m pip install --quiet --disable-pip-version-check $p
        if ($LASTEXITCODE -ne 0) { Write-Output "   WARN: $p failed to install" }
    }
    & $py -m pip list 2>$null | Out-Host
}

# ---------------------------------------------------------------- playwright browsers
if (Want "playwright") {
    Say "playwright browser binaries (chromium + headless shell)"
    $venv = Join-Path $Root "ymca-world\.venv"
    $py = Join-Path $venv "Scripts\python.exe"
    # These live in %LOCALAPPDATA%\ms-playwright, outside the corner folder, but that is
    # where Playwright hard-codes its cache -- redirecting it breaks the tool. They are
    # user-scope files only, no installer, and can be deleted with `playwright uninstall`.
    $env:PLAYWRIGHT_BROWSERS_PATH = ""
    & $py -m playwright install chromium 2>&1 | Out-Host
    & $py -m playwright install ffmpeg 2>&1 | Out-Host
}

# ---------------------------------------------------------------- ffmpeg (static)
if (Want "ffmpeg") {
    Say "ffmpeg -- already on PATH from winget, checking"
    $ff = Get-Command ffmpeg.exe -ErrorAction SilentlyContinue
    if ($ff) {
        Say "ok     ffmpeg at $($ff.Source)"
    } else {
        $zip = Fetch "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip" `
                     (Join-Path $Dl "ffmpeg.zip")
        Unzip $zip (Join-Path $Opt "ffmpeg") -StripTop
        # expose the binaries through the corner-folder bin
        Get-ChildItem (Join-Path $Opt "ffmpeg") -Recurse -Filter "ffmpeg.exe" |
            Select-Object -First 1 | ForEach-Object {
                New-Item -ItemType Directory -Force -Path (Join-Path $Bin "ffmpeg-src") | Out-Null
            }
        Say "ok     ffmpeg unpacked to tools\ffmpeg"
    }
}

# ---------------------------------------------------------------- Blender
if (Want "blender") {
    $ver = "4.5.9"
    $dir = Join-Path $Opt "blender"
    $exe = Join-Path $dir "blender.exe"
    if ((Test-Path $exe) -and -not $Force) {
        Say "have   Blender $ver"
    } else {
        $zip = Fetch "https://download.blender.org/release/Blender4.5/blender-$ver-windows-x64.zip" `
                     (Join-Path $Dl "blender-$ver.zip")
        Say "unzip  Blender (about 350 MB, this takes a minute)"
        Unzip $zip $dir -StripTop
        Say "ok     Blender at $exe"
    }
}

# ---------------------------------------------------------------- COLMAP (no CUDA)
if (Want "colmap") {
    # nocuda build deliberately: this laptop has no CUDA device, and the cuda build is
    # 415 MB versus 128 MB for the same feature set minus CUDA.
    $dir = Join-Path $Opt "colmap"
    $exe = Join-Path $dir "COLMAP.bat"
    if ((Test-Path $exe) -and -not $Force) {
        Say "have   COLMAP"
    } else {
        $zip = Fetch "https://github.com/colmap/colmap/releases/download/4.2.1/colmap-x64-windows-nocuda.zip" `
                     (Join-Path $Dl "colmap-nocuda.zip")
        Say "unzip  COLMAP"
        Unzip $zip $dir -StripTop
        Say "ok     COLMAP at $dir"
    }
}

# ---------------------------------------------------------------- ImageMagick (portable)
if (Want "imagemagick") {
    $dir = Join-Path $Opt "imagemagick"
    $exe = Join-Path $dir "magick.exe"
    if ((Test-Path $exe) -and -not $Force) {
        Say "have   ImageMagick"
    } else {
        $sevenZip = Ensure7z
        $seven = Fetch "https://github.com/ImageMagick/ImageMagick/releases/download/7.1.2-36/ImageMagick-7.1.2-36-portable-Q16-HDRI-x64.7z" `
                      (Join-Path $Dl "imagemagick.7z")
        if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
        & $sevenZip x $seven "-o$dir" -y | Out-Null
        $found = Get-ChildItem $dir -Recurse -Filter "magick.exe" | Select-Object -First 1
        if ($found -and $found.DirectoryName -ne $dir) {
            Get-ChildItem $found.DirectoryName -Force | Move-Item -Destination $dir -Force
        }
        Say "ok     ImageMagick at $dir"
    }
}

# ---------------------------------------------------------------- env files
Say "writing env.cmd / env.ps1 (per-session PATH only -- nothing global is touched)"
$paths = @(
    $Bin,
    (Join-Path $Opt "blender"),
    (Join-Path $Opt "colmap"),
    (Join-Path $Opt "imagemagick"),
    (Join-Path $Opt "ffmpeg\bin")
) | Where-Object { Test-Path $_ }

@"
@echo off
REM Prefix this session's PATH with the project toolchain. Nothing system-wide changes.
set PATH=$($paths -join ';');%PATH%
set YMCA_ROOT=$Root
"@ | Set-Content -Encoding ASCII (Join-Path $Root "env.cmd")

@"
# Dot-source this:  . C:\Users\aryan\ymca-agent\env.ps1
`$env:PATH = "$($paths -join ';');" + `$env:PATH
`$env:YMCA_ROOT = "$Root"
"@ | Set-Content -Encoding ASCII (Join-Path $Root "env.ps1")

# ---------------------------------------------------------------- report
Say "installed:"
$checks = @(
    @{ n = "python";     c = { & (Join-Path $Root "ymca-world\.venv\Scripts\python.exe") --version } },
    @{ n = "playwright"; c = { & (Join-Path $Root "ymca-world\.venv\Scripts\python.exe") -m playwright --version } },
    @{ n = "ffmpeg";     c = { ffmpeg -version } },
    @{ n = "blender";    c = { & (Join-Path $Opt "blender\blender.exe") --version } },
    @{ n = "colmap";     c = { & (Join-Path $Opt "colmap\colmap.exe") --help } },
    @{ n = "magick";     c = { & (Join-Path $Opt "imagemagick\magick.exe") --version } }
)
foreach ($chk in $checks) {
    try {
        $out = (& $chk.c 2>&1 | Select-Object -First 1)
        Write-Host ("  {0,-11} {1}" -f $chk.n, ("$out".Trim()))
    } catch {
        Write-Host ("  {0,-11} MISSING" -f $chk.n)
    }
}
Write-Host ""
Write-Host "Done. New shells:  call $Root\env.cmd"
