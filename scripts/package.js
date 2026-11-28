'use strict';
// Builds dist/ToolShoppy-Print.zip: the app, its modules and a private copy of Node.js,
// so a shop can install it without installing anything else. Run on 64-bit Windows:
//   npm run package
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const crypto = require('crypto');

if (process.platform !== 'win32' || process.arch !== 'x64') {
  console.error('Build the package on 64-bit Windows (the bundled modules are platform specific).');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const STAGE = path.join(DIST, 'ToolShoppy-Print');
const APP = path.join(STAGE, 'app');
const { version } = require('../package.json');

const GPL_TEXT = [
  'C:\\Program Files\\Git\\mingw64\\share\\licenses\\gcc-libs\\COPYING3',
  process.env.GPL3_TEXT,
].find((f) => f && fs.existsSync(f));
if (!GPL_TEXT) {
  console.error('The GPL-3.0 licence text is needed for SumatraPDF. Set GPL3_TEXT to its path.');
  process.exit(1);
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(APP, { recursive: true });

for (const item of ['server.js', 'package.json', 'package-lock.json', 'lib', 'public', 'node_modules']) {
  fs.cpSync(path.join(ROOT, item), path.join(APP, item), { recursive: true });
}
fs.cpSync(path.join(ROOT, 'installer'), STAGE, { recursive: true });
fs.mkdirSync(path.join(STAGE, 'node'));
fs.copyFileSync(process.execPath, path.join(STAGE, 'node', 'node.exe'));

const licences = path.join(STAGE, 'licences');
fs.mkdirSync(licences);
fs.copyFileSync(GPL_TEXT, path.join(licences, 'GPL-3.0.txt'));
fs.writeFileSync(path.join(licences, 'NOTICE.txt'), [
  'ToolShoppy Print includes the following software.',
  '',
  `Node.js ${process.version} (node\\node.exe), MIT licence and others.`,
  `  https://github.com/nodejs/node/blob/${process.version}/LICENSE`,
  '',
  'SumatraPDF 3.4.6 (used to send PDFs to the printer, run as a separate program),',
  '  GNU GPL version 3, with some parts under BSD licences. See GPL-3.0.txt.',
  '  Source code: https://github.com/sumatrapdfreader/sumatrapdf',
  '',
  'Inter font (app\\public\\fonts), Copyright 2016 The Inter Project Authors',
  '  (https://github.com/rsms/inter), SIL Open Font License 1.1: https://openfontlicense.org',
  '',
  'Tabler Icons (app\\public\\icons.svg), MIT licence, Copyright (c) Pawel Kuna:',
  '  Permission is hereby granted, free of charge, to any person obtaining a copy of this',
  '  software and associated documentation files (the "Software"), to deal in the Software',
  '  without restriction, including without limitation the rights to use, copy, modify,',
  '  merge, publish, distribute, sublicense, and/or sell copies of the Software, and to',
  '  permit persons to whom the Software is furnished to do so, subject to the following',
  '  conditions: The above copyright notice and this permission notice shall be included',
  '  in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED',
  '  "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED',
  '  TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND',
  '  NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR',
  '  ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR',
  '  OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR',
  '  OTHER DEALINGS IN THE SOFTWARE.',
  '',
  'Node.js packages in app\\node_modules keep their own licence files inside their folders.',
  'sharp includes libvips, GNU LGPL version 3: https://github.com/lovell/sharp-libvips',
  '',
].join('\r\n'));

// Batch and PowerShell files must have Windows line endings.
for (const f of fs.readdirSync(STAGE)) {
  if (!/\.(cmd|ps1|txt)$/i.test(f)) continue;
  const file = path.join(STAGE, f);
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace(/\n/g, '\r\n').replace(/\{VERSION\}/g, version);
  fs.writeFileSync(file, text);
}

const zip = path.join(DIST, 'ToolShoppy-Print.zip');
execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, 'ToolShoppy-Print'], { cwd: DIST, stdio: 'inherit' });
const size = fs.statSync(zip).size;
const sha = crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
console.log(`Built ${zip}\n  version ${version}\n  ${(size / 1024 / 1024).toFixed(1)} MB\n  sha256 ${sha}`);
