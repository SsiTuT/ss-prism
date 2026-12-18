$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$extDir = Join-Path $root "extension"
$helperDir = Join-Path $root "local-helper"
$distDir = Join-Path $root "dist"

$manifest = Get-Content (Join-Path $extDir "manifest.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$ver = $manifest.version

New-Item -ItemType Directory -Force -Path $distDir | Out-Null

$extZip = Join-Path $distDir "prism-edge-extension-v$ver.zip"
$helperZip = Join-Path $distDir "prism-edge-local-helper-v$ver.zip"

if (Test-Path $extZip) { Remove-Item -Force $extZip }
if (Test-Path $helperZip) { Remove-Item -Force $helperZip }

# Package extension with manifest.json directly at the ZIP root (required by Edge Partner Center)
Compress-Archive -Path (Join-Path $extDir "*") -DestinationPath $extZip -CompressionLevel Optimal

# Package optional local helper for GitHub Releases / sharing
Compress-Archive -Path (Join-Path $helperDir "*") -DestinationPath $helperZip -CompressionLevel Optimal

Write-Host "[OK] Extension Store ZIP: $extZip"
Write-Host "[OK] Local Helper ZIP:    $helperZip"
