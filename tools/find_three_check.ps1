# Locate the "packed_depth_stencil" check inside the bundled three.js dep on the laptop.
# It is not in node_modules/three/build (the library ships elsewhere), so grep the Vite
# pre-bundle instead. Output is the line plus surrounding context.
param(
    [string]$Root = "C:\Users\aryan\ymca-agent\ymca-world"
)
$files = Get-ChildItem (Join-Path $Root "node_modules\.vite\deps") -Filter "three.module-*.js"
foreach ($f in $files) {
    Write-Output "--- $($f.Name)  ($([int]($f.Length/1024)) KB)"
    $hits = Select-String -Path $f.FullName -Pattern 'packed_depth_stencil'
    if (-not $hits) { Write-Output "    no match"; continue }
    foreach ($h in $hits) {
        Write-Output "    line $($h.LineNumber)"
        $len = $h.Line.Length
        $start = [Math]::Max(0, $h.Line.IndexOf('packed_depth_stencil') - 900)
        $end = [Math]::Min($len, $h.Line.IndexOf('packed_depth_stencil') + 500)
        Write-Output $h.Line.Substring($start, $end - $start)
    }
}
