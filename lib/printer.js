'use strict';
// Detects Windows printers and sends PDFs to them through SumatraPDF (bundled by pdf-to-printer).
const { print } = require('pdf-to-printer');
const { runPowerShell } = require('./powershell');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Jobs are sent one at a time so two orders never interleave.
let chain = Promise.resolve();
function enqueue(fn) {
  const p = chain.then(fn, fn);
  chain = p.catch(() => {});
  return p;
}

const DETECT_SCRIPT = `
Add-Type -AssemblyName System.Drawing
$list = foreach ($p in Get-CimInstance Win32_Printer) {
  $trays = @()
  try {
    $s = New-Object System.Drawing.Printing.PrinterSettings
    $s.PrinterName = $p.Name
    if ($s.IsValid) { $trays = @($s.PaperSources | ForEach-Object { $_.SourceName }) }
  } catch {}
  [pscustomobject]@{
    name = $p.Name; isDefault = [bool]$p.Default; offline = [bool]($p.WorkOffline -or $p.PrinterStatus -eq 7)
    port = $p.PortName; driver = $p.DriverName
    capabilities = @($p.CapabilityDescriptions); papers = @($p.PrinterPaperNames); trays = $trays
  }
}
ConvertTo-Json -InputObject @($list) -Depth 4 -Compress
`;

// Software "printers" that save a file or forward elsewhere instead of putting ink on paper.
const VIRTUAL = /pdf|onenote|xps|fax|anydesk|teamviewer|send to|document writer|image writer/i;

const strings = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter((x) => typeof x === 'string' && x.trim());

function parsePrinters(json) {
  const raw = JSON.parse(json || '[]');
  return (Array.isArray(raw) ? raw : [raw])
    .filter((p) => p && p.name)
    .map((p) => {
      const caps = strings(p.capabilities).map((c) => c.toLowerCase());
      return {
        name: String(p.name),
        isDefault: !!p.isDefault,
        offline: !!p.offline,
        color: caps.includes('color'),
        duplex: caps.includes('duplex'),
        virtual: VIRTUAL.test(`${p.name} ${p.driver || ''}`) || /^(nul:|portprompt:|file:|shrfax:)$/i.test(p.port || ''),
        papers: [...new Set(strings(p.papers))],
        trays: [...new Set(strings(p.trays))],
      };
    });
}

// Sensible first choices: a mono printer for B&W work, a colour one for colour.
function suggest(printers) {
  const real = printers.filter((p) => !p.virtual);
  const rank = (list) => list.slice().sort((a, b) => Number(a.offline) - Number(b.offline) || Number(b.isDefault) - Number(a.isDefault));
  const mono = rank(real.filter((p) => !p.color));
  const color = rank(real.filter((p) => p.color));
  const bw = mono[0] || color[0] || null;
  return { bw: bw ? bw.name : '', color: color[0] ? color[0].name : '' };
}

async function detectPrinters() {
  const printers = parsePrinters(await runPowerShell(DETECT_SCRIPT));
  const def = printers.find((p) => p.isDefault);
  return { printers, default: def ? def.name : null, suggested: suggest(printers) };
}

// opts: { color, duplex, copies, landscape }
function printFile(pdfPath, opts, settings) {
  return enqueue(async () => {
    if (opts.expiresAt && Date.now() >= opts.expiresAt) throw new Error('Online order expired before printing.');
    if (opts.color && !settings.colorPrinter) {
      throw new Error('No colour printer is set. Choose one in Settings, then print again.');
    }
    const setup = (opts.color ? settings.colorSetup : settings.bwSetup) || {};
    if (opts.duplex && setup.duplex === false) {
      throw new Error('Both-sides printing is turned off for this printer. Change it in Settings, then print again.');
    }
    if (settings.dryRun) {
      await sleep(1200);
      return { dryRun: true };
    }
    const o = {
      scale: setup.scale || 'fit',
      monochrome: !opts.color,
      side: opts.duplex ? (opts.landscape ? 'duplexshort' : 'duplexlong') : 'simplex',
      copies: opts.copies,
    };
    const target = opts.color ? settings.colorPrinter : settings.bwPrinter;
    if (target) o.printer = target;
    if (setup.paper) o.paperSize = setup.paper;
    if (setup.tray) o.bin = setup.tray;
    try {
      await print(pdfPath, o);
    } catch (e) {
      console.error('Windows print failed:', e.message);
      throw new Error(`Windows could not print to ${target || 'the default printer'}. Check that it is installed, switched on and has paper.`);
    }
    return { dryRun: false };
  });
}

module.exports = { printFile, detectPrinters, parsePrinters, suggest };
