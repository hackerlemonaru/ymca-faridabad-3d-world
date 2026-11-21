# Prove every tool in the corner folder actually runs, not merely exists.
#
# "Installed" is not the same as "works": a missing DLL on the PATH, a broken venv, or a
# browser that refuses to launch all look like success until something tries to use them.
# This script exercises each tool with a real invocation and reports pass/fail per tool.
param(
    [string]$Root = "C:\Users\aryan\ymca-agent"
)
$ErrorActionPreference = "Continue"
. (Join-Path $Root "env.ps1")
$venv = Join-Path $Root "ymca-world\.venv\Scripts\python.exe"
$opt  = Join-Path $Root "tools"
$pass = 0; $fail = 0

function Check([string]$name, [scriptblock]$body) {
    try {
        $out = & $body 2>&1 | Out-String
        $line = ($out.Trim() -split "`n" | Select-Object -First 1).Trim()
        if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne $null -and $out -match "error|Error|cannot|not recognized") {
            throw "$line"
        }
        Write-Host ("  PASS  {0,-12} {1}" -f $name, $line.Substring(0, [Math]::Min(96, $line.Length)))
        $script:pass++
    } catch {
        Write-Host ("  FAIL  {0,-12} {1}" -f $name, ("$_".Split("`n")[0]))
        $script:fail++
    }
}

Write-Host "--- interpreters"
Check "python"     { & $venv --version }
Check "node"       { node --version }
Check "npm"        { npm --version }
Check "git"        { git --version }

Write-Host "--- media"
Check "ffmpeg"     { ffmpeg -version }
Check "ffprobe"    { ffprobe -version }
Check "magick"     {
    $t = Join-Path $env:TEMP "ymca_magick_test.png"
    & "$opt\imagemagick\magick.exe" -size 64x64 gradient:blue-tomato $t
    $ok = (Test-Path $t)
    Remove-Item $t -Force -ErrorAction SilentlyContinue
    if ($ok) { "wrote and re-read a 64x64 image" } else { throw "no output file" }
}

Write-Host "--- 3D / photogrammetry"
Check "blender"    { & "$opt\blender\blender.exe" --version }
Check "colmap"     { & "$opt\colmap\colmap.exe" --help }
Check "trimesh"    { & $venv -c "import trimesh, numpy; print('trimesh', trimesh.__version__, '| numpy', numpy.__version__)" }
Check "opencv"     { & $venv -c "import cv2; print('cv2', cv2.__version__)" }
Check "pygltflib"  { & $venv -c "import pygltflib; print('pygltflib ok')" }
Check "pyproj"     { & $venv -c "import pyproj; print('pyproj', pyproj.__version__)" }

Write-Host "--- browser / capture"
Check "playwright" { & $venv -m playwright --version }
Check "pw chromium" {
    $code = 'from playwright.sync_api import sync_playwright' + "`n" +
            'with sync_playwright() as pw:' + "`n" +
            '    b = pw.chromium.launch()' + "`n" +
            '    p = b.new_page()' + "`n" +
            '    p.set_content("<b>ok</b>")' + "`n" +
            '    print("bundled chromium launched:", p.inner_text("b"))' + "`n" +
            '    b.close()'
    $tmp = Join-Path $env:TEMP "ymca_pw_check.py"
    Set-Content -Path $tmp -Value $code -Encoding ASCII
    & $venv $tmp
    Remove-Item $tmp -Force -ErrorAction SilentlyContinue
}
Check "chrome gpu" {
    # the capture path drives real Chrome, so confirm it exists and reports a GPU
    $chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
    if (-not (Test-Path $chrome)) { throw "chrome.exe not found" }
    $html = Join-Path $env:TEMP "ymca_gpu.html"
    Set-Content -Path $html -Encoding ASCII -Value @'
<html><body><pre id=o></pre><script>
var c=document.createElement('canvas'),g=c.getContext('webgl2');
var d=g&&g.getExtension('WEBGL_debug_renderer_info');
document.getElementById('o').textContent=g?(d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):'webgl2'):'none';
</script></body></html>
'@
    $out = & $chrome --headless=new --use-angle=d3d11 --disable-gpu-sandbox --dump-dom "file:///$($html -replace '\\','/')" 2>$null | Out-String
    Remove-Item $html -Force -ErrorAction SilentlyContinue
    if ($out -match "Radeon|ANGLE|Intel|NVIDIA") { ($out -split "`n" | Where-Object { $_ -match "Radeon|ANGLE" })[0].Trim() }
    else { throw "no GPU renderer string" }
}

Write-Host ""
Write-Host "passed $pass, failed $fail"
if ($fail -gt 0) { exit 1 }
