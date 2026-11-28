# Removes the program and its shortcuts. Shop data is kept unless you choose to delete it.
$ErrorActionPreference = 'Stop'
$target = $PSScriptRoot
if (-not (Test-Path (Join-Path $target 'app\server.js'))) { Write-Host 'This does not look like an installed copy.'; exit 1 }
$running = Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($target, [StringComparison]::OrdinalIgnoreCase) }
if ($running) { Write-Host 'Close the ToolShoppy Print window first.'; exit 1 }
if ((Read-Host 'Remove ToolShoppy Print? (y/N)') -notmatch '^[Yy]') { exit 0 }

$places = @([Environment]::GetFolderPath('Desktop'), (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs'), [Environment]::GetFolderPath('Startup'))
foreach ($place in $places) {
  $link = Join-Path $place 'ToolShoppy Print.lnk'
  if (Test-Path $link) { Remove-Item -Force $link }
}
foreach ($name in 'app', 'node', 'licences') { Remove-Item -Recurse -Force (Join-Path $target $name) -ErrorAction SilentlyContinue }

$data = Join-Path $env:LOCALAPPDATA 'ToolShoppyPrint'
if ((Test-Path $data) -and ((Read-Host 'Also delete your settings, orders and scans? (y/N)') -match '^[Yy]')) {
  Remove-Item -Recurse -Force $data
}
Write-Host "Removed. You can now delete the folder $target"
