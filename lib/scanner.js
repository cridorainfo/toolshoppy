'use strict';
// Scans with the shop's scanner through Windows Image Acquisition (built into Windows).
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { PDFDocument } = require('pdf-lib');
const { runPowerShell } = require('./powershell');

const MAX_PAGES = 100;

const LIST_SCRIPT = `
$dm = New-Object -ComObject WIA.DeviceManager
$list = foreach ($d in $dm.DeviceInfos) {
  if ($d.Type -eq 1) { [pscustomobject]@{ id = $d.DeviceID; name = [string]$d.Properties.Item('Name').Value } }
}
ConvertTo-Json -InputObject @($list) -Compress
`;

// SCAN_DEVICE, SCAN_SOURCE (flatbed|feeder), SCAN_COLOR (color|gray), SCAN_DPI, SCAN_DIR
const SCAN_SCRIPT = `
function Set-Prop($props, [int]$id, $value) { foreach ($p in $props) { if ($p.PropertyID -eq $id) { try { $p.Value = $value } catch {} } } }
$dm = New-Object -ComObject WIA.DeviceManager
$info = $null
foreach ($d in $dm.DeviceInfos) { if ($d.DeviceID -eq $env:SCAN_DEVICE) { $info = $d } }
if (-not $info) { throw 'The scanner was not found. Check that it is switched on and connected.' }
$device = $info.Connect()
$feeder = $env:SCAN_SOURCE -eq 'feeder'
Set-Prop $device.Properties 3088 ($(if ($feeder) { 1 } else { 2 }))
$item = $device.Items.Item(1)
Set-Prop $item.Properties 6146 ($(if ($env:SCAN_COLOR -eq 'gray') { 2 } else { 1 }))
Set-Prop $item.Properties 6147 ([int]$env:SCAN_DPI)
Set-Prop $item.Properties 6148 ([int]$env:SCAN_DPI)
$jpeg = '{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}'
$count = 0
while ($count -lt ${MAX_PAGES}) {
  try { $image = $item.Transfer($jpeg) }
  catch {
    $code = '{0:X8}' -f $_.Exception.HResult
    if ($count -gt 0 -and $feeder) { break }
    if ($code -eq '80210003') { throw 'The document feeder is empty.' }
    if ($code -eq '80210006') { throw 'The scanner is busy. Try again in a moment.' }
    if ($code -eq '80210002') { throw 'Paper jam in the scanner.' }
    throw $_.Exception.Message
  }
  $count++
  $image.SaveFile((Join-Path $env:SCAN_DIR ('page-{0:D3}.img' -f $count)))
  if (-not $feeder) { break }
}
"$count"
`;

async function listScanners() {
  const raw = JSON.parse((await runPowerShell(LIST_SCRIPT)).trim() || '[]');
  return (Array.isArray(raw) ? raw : [raw]).filter((d) => d && d.id).map((d) => ({ id: String(d.id), name: String(d.name || 'Scanner') }));
}

// Writes page images into outDir and returns their paths in order.
async function scanImages({ device, source, color, dpi }, outDir) {
  await runPowerShell(SCAN_SCRIPT, {
    SCAN_DEVICE: String(device), SCAN_SOURCE: source, SCAN_COLOR: color, SCAN_DPI: String(dpi), SCAN_DIR: outDir,
  }, 5 * 60 * 1000);
  const files = fs.readdirSync(outDir).filter((f) => /^page-\d+\.img$/.test(f)).sort();
  if (!files.length) throw new Error('The scanner returned no pages.');
  return files.map((f) => path.join(outDir, f));
}

// Appends scanned images to pdfPath (creating it if needed) and returns the page count.
async function addPages(pdfPath, imagePaths, dpi) {
  const doc = fs.existsSync(pdfPath) ? await PDFDocument.load(fs.readFileSync(pdfPath)) : await PDFDocument.create();
  for (const file of imagePaths) {
    // Scanners may hand back BMP, PNG or JPEG whatever was asked for; normalise to JPEG.
    const img = sharp(file, { limitInputPixels: 120e6 });
    const { data, info } = await img.jpeg({ quality: 82 }).toBuffer({ resolveWithObject: true });
    const embedded = await doc.embedJpg(data);
    const w = (info.width / dpi) * 72;
    const h = (info.height / dpi) * 72;
    doc.addPage([w, h]).drawImage(embedded, { x: 0, y: 0, width: w, height: h });
  }
  if (doc.getPageCount() > MAX_PAGES) throw new Error(`A scan can have at most ${MAX_PAGES} pages.`);
  fs.writeFileSync(pdfPath, await doc.save());
  return doc.getPageCount();
}

module.exports = { listScanners, scanImages, addPages };
