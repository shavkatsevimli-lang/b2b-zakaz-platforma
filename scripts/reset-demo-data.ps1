$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$pgliteDir = Join-Path $root "backend\runtime\pglite"
$pgliteTestDir = Join-Path $root "backend\runtime\pglite-test"

if (Test-Path $pgliteDir) {
  Remove-Item -LiteralPath $pgliteDir -Recurse -Force
}

if (Test-Path $pgliteTestDir) {
  Remove-Item -LiteralPath $pgliteTestDir -Recurse -Force
}

Write-Output "Demo data reset qilindi."
