# Installs ToolShoppy Print for the current Windows user. No administrator rights needed.
# Settings, orders and scans live in %LOCALAPPDATA%\ToolShoppyPrint\data and survive updates.
param(
  [string]$Target = (Join-Path $env:LOCALAPPDATA 'Programs\ToolShoppyPrint'),
  [switch]$NoShortcuts,
  [string]$Startup = ''
)
$ErrorActionPreference = 'Stop'
$source = $PSScriptRoot

if (-not (Test-Path (Join-Path $source 'node\node.exe'))) {
  Write-Host 'Unzip the whole folder first, then run Install.cmd from inside it.' -ForegroundColor Red
  exit 1
}

$running = Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Target, [StringComparison]::OrdinalIgnoreCase) }
if ($running) {
  Write-Host 'ToolShoppy Print is running. Close its black window, then run Install.cmd again.' -ForegroundColor Red
  exit 1
}

Write-Host "Installing ToolShoppy Print {VERSION} to $Target"
New-Item -ItemType Directory -Force $Target | Out-Null
# Replace only the program folders this installer owns.
foreach ($name in 'app', 'node', 'licences') {
  $old = Join-Path $Target $name
  if (Test-Path $old) { Remove-Item -Recurse -Force $old }
  Copy-Item -Recurse (Join-Path $source $name) $old
}
foreach ($name in 'Start ToolShoppy Print.cmd', 'Uninstall.cmd', 'uninstall.ps1', 'README.txt') {
  Copy-Item -Force (Join-Path $source $name) (Join-Path $Target $name)
}

if (-not $NoShortcuts) {
  $shell = New-Object -ComObject WScript.Shell
  $places = @([Environment]::GetFolderPath('Desktop'), (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs'))
  if (-not $Startup) { $Startup = Read-Host 'Start ToolShoppy Print automatically when Windows starts? (y/N)' }
  $startupLink = Join-Path ([Environment]::GetFolderPath('Startup')) 'ToolShoppy Print.lnk'
  if ($Startup -match '^[Yy]') { $places += [Environment]::GetFolderPath('Startup') }
  elseif (Test-Path $startupLink) { Remove-Item -Force $startupLink }
  foreach ($place in $places) {
    $link = $shell.CreateShortcut((Join-Path $place 'ToolShoppy Print.lnk'))
    $link.TargetPath = Join-Path $Target 'Start ToolShoppy Print.cmd'
    $link.WorkingDirectory = $Target
    $link.Save()
  }
}

Write-Host ''
Write-Host 'Installed.' -ForegroundColor Green
Write-Host 'Double-click "ToolShoppy Print" on your desktop. When Windows Firewall asks, allow Private networks.'
