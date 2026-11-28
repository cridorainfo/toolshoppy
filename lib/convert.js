'use strict';
// Turns every upload (PDF, photo, Word/PowerPoint/Excel) into a PDF and counts its pages.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { PDFDocument } = require('pdf-lib');
const sharp = require('sharp');
const { FILES_DIR } = require('./store');

const A4 = { w: 595.28, h: 841.89 };
const OFFICE_EXT = new Set(['doc', 'docx', 'odt', 'rtf', 'ppt', 'pptx', 'odp', 'xls', 'xlsx', 'ods']);

class UserError extends Error {}

function findSoffice() {
  const cands = [
    process.env.SOFFICE_PATH,
    'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
    'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
  ].filter(Boolean);
  return cands.find((c) => fs.existsSync(c)) || null;
}

function docsSupported() {
  return !!findSoffice();
}

function detectKind(head, ext) {
  if (head.subarray(0, 1024).includes('%PDF')) return 'pdf';
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image';
  if (head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image';
  if (head.subarray(0, 4).toString('latin1') === 'GIF8') return 'image';
  if (head.subarray(0, 4).toString('latin1') === 'RIFF' && head.subarray(8, 12).toString('latin1') === 'WEBP') return 'image';
  if (head.subarray(0, 2).toString('latin1') === 'II' && head[2] === 0x2a) return 'image';
  if (head.subarray(0, 2).toString('latin1') === 'MM' && head[3] === 0x2a) return 'image';
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  const isOle = head.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
  if ((isZip || isOle || ext === 'rtf') && OFFICE_EXT.has(ext)) return 'office';
  return null;
}

async function imageToPdfBytes(srcPath) {
  let jpg;
  try {
    jpg = await sharp(srcPath, { failOn: 'error', limitInputPixels: 40000000 })
      .rotate() // honour phone EXIF orientation
      .flatten({ background: '#ffffff' })
      .resize({ width: 3508, height: 3508, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer({ resolveWithObject: true });
  } catch (_) {
    throw new UserError('This image could not be read. Try a JPG or PNG.');
  }
  const { width, height } = jpg.info;
  const landscape = width > height;
  const pageW = landscape ? A4.h : A4.w;
  const pageH = landscape ? A4.w : A4.h;
  const margin = 18;
  const scale = Math.min((pageW - 2 * margin) / width, (pageH - 2 * margin) / height);
  const w = width * scale;
  const h = height * scale;
  const doc = await PDFDocument.create();
  const img = await doc.embedJpg(jpg.data);
  const page = doc.addPage([pageW, pageH]);
  page.drawImage(img, { x: (pageW - w) / 2, y: (pageH - h) / 2, width: w, height: h });
  return Buffer.from(await doc.save());
}

let officeChain = Promise.resolve();
function officeToPdf(srcPath, ext) {
  const run = async () => {
    const soffice = findSoffice();
    if (!soffice) throw new UserError('Word/PowerPoint files are not supported on this shop computer. Please upload a PDF.');
    const work = await fsp.mkdtemp(path.join(os.tmpdir(), 'printshop-'));
    try {
      const input = path.join(work, 'input.' + ext);
      await fsp.copyFile(srcPath, input);
      const profile = 'file:///' + path.join(work, 'profile').replace(/\\/g, '/');
      await new Promise((resolve, reject) => {
        execFile(
          soffice,
          ['--headless', '--norestore', `-env:UserInstallation=${profile}`, '--convert-to', 'pdf', '--outdir', work, input],
          { timeout: 90000, windowsHide: true },
          (err) => (err ? reject(err) : resolve())
        );
      });
      return await fsp.readFile(path.join(work, 'input.pdf'));
    } catch (e) {
      if (e instanceof UserError) throw e;
      throw new UserError('This document could not be converted. Please upload it as a PDF.');
    } finally {
      fsp.rm(work, { recursive: true, force: true }).catch(() => {});
    }
  };
  const p = officeChain.then(run, run);
  officeChain = p.catch(() => {});
  return p;
}

async function inspectPdf(bytes, maxPages) {
  let doc;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
  } catch (e) {
    if (/encrypt/i.test(e.message)) throw new UserError('This PDF is password protected. Remove the password and upload again.');
    throw new UserError('This PDF could not be read. Try saving it again as a PDF.');
  }
  const pages = doc.getPageCount();
  if (pages < 1) throw new UserError('This PDF has no pages.');
  if (pages > maxPages) throw new UserError(`This file has ${pages} pages. The limit is ${maxPages} pages per file.`);
  const first = doc.getPage(0);
  const { width, height } = first.getSize();
  const rot = ((first.getRotation().angle % 360) + 360) % 360;
  const landscape = rot === 90 || rot === 270 ? height > width : width > height;
  return { pages, landscape };
}

// Returns { fileId, pages, landscape }. The PDF is stored as <FILES_DIR>/<fileId>.pdf
async function processUpload(tmpPath, originalName, maxPages, options = {}) {
  const ext = path.extname(originalName).slice(1).toLowerCase();
  const fh = await fsp.open(tmpPath, 'r');
  const head = Buffer.alloc(2048);
  const { bytesRead } = await fh.read(head, 0, 2048, 0);
  await fh.close();
  const kind = detectKind(head.subarray(0, bytesRead), ext);
  if (options.online && kind === 'office') throw new UserError('Online orders accept PDF and photos only.');
  if (!kind) throw new UserError('Unsupported file type. Upload a PDF or a photo (JPG/PNG).');

  let pdfBytes;
  if (kind === 'pdf') pdfBytes = await fsp.readFile(tmpPath);
  else if (kind === 'image') pdfBytes = await imageToPdfBytes(tmpPath);
  else pdfBytes = await officeToPdf(tmpPath, ext);

  const info = await inspectPdf(pdfBytes, maxPages);
  const fileId = options.fileId || crypto.randomBytes(8).toString('hex');
  await fsp.writeFile(path.join(FILES_DIR, fileId + '.pdf'), pdfBytes);
  return { fileId, pages: info.pages, landscape: info.landscape };
}

module.exports = { processUpload, docsSupported, UserError };
