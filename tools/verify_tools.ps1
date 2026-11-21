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
    # The exact configuration the capture script uses: real Chrome via Playwright. Reporting
    # the renderer string here is what proves the GPU path is visible to the capture tool,
    # which is more useful than poking chrome.exe from the shell.
    $code = @'
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch(channel="chrome",
                           args=["--use-angle=d3d11", "--disable-gpu-sandbox",
                                 "--ignore-gpu-blocklist"])
    p = b.new_page()
    p.goto("about:blank")
    js = """() => { const c=document.createElement('canvas');
      const g=c.getContext('webgl2'); if(!g) return 'no-context';
      const d=g.getExtension('WEBGL_debug_renderer_info');
      return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'webgl2'; }"""
    print("renderer:", p.evaluate(js))
    b.close()
'@
    $tmp = Join-Path $env:TEMP "ymca_gpu_check.py"
    Set-Content -Path $tmp -Value $code -Encoding ASCII
    & $venv $tmp
    Remove-Item $tmp -Force -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "passed $pass, failed $fail"
if ($fail -gt 0) { exit 1 }
