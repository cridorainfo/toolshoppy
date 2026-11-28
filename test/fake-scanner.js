'use strict';
// Preloaded by scanner.test.js: replaces only the parts that talk to real hardware.
const path = require('path');
const sharp = require('sharp');
const scanner = require('../lib/scanner');

scanner.listScanners = async () => [{ id: 'fake-1', name: 'Fake Scanner' }];
scanner.scanImages = async ({ device, source }, outDir) => {
  if (device !== 'fake-1') throw new Error('The scanner was not found. Check that it is switched on and connected.');
  const files = [];
  for (let i = 1; i <= (source === 'feeder' ? 2 : 1); i++) {
    const file = path.join(outDir, `page-00${i}.img`);
    await sharp({ create: { width: 1654, height: 2339, channels: 3, background: '#fff' } }).png().toFile(file);
    files.push(file);
  }
  return files;
};
