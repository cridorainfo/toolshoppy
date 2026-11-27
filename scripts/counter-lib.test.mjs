// Pure logic behind the counter tools (scan, ID card, photo sheet, pages per sheet, bill, signature).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../assets/js/counter-lib.js');
const close = (a, b, eps = 0.5) => assert.ok(Math.abs(a - b) <= eps, `${a} is not close to ${b}`);

test('corners given in any order become top-left, top-right, bottom-right, bottom-left', () => {
  const q = C.orderQuad([{ x: 90, y: 95 }, { x: 10, y: 12 }, { x: 8, y: 99 }, { x: 94, y: 9 }]);
  assert.deepEqual(q.map((p) => [p.x, p.y]), [[10, 12], [94, 9], [90, 95], [8, 99]]);
});

test('homography maps each output corner onto the matching photo corner', () => {
  const out = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }];
  const photo = [{ x: 31, y: 22 }, { x: 180, y: 40 }, { x: 170, y: 300 }, { x: 20, y: 270 }];
  const h = C.homography(out, photo);
  out.forEach((p, i) => {
    const m = C.applyHomography(h, p.x, p.y);
    close(m.x, photo[i].x, 1e-6);
    close(m.y, photo[i].y, 1e-6);
  });
});

test('warping an axis-aligned quad crops exactly that region', () => {
  // 4x4 image where each pixel's red value is x*10 + y
  const src = new Uint8ClampedArray(4 * 4 * 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) src.set([x * 10 + y, 0, 0, 255], (y * 4 + x) * 4);
  const quad = [{ x: 1, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 3 }, { x: 1, y: 3 }];
  const out = C.warp(src, 4, 4, quad, 2, 2);
  assert.deepEqual([out[0], out[4], out[8], out[12]], [11, 21, 12, 22]);
});

test('output size follows the quad edges and respects the cap', () => {
  const quad = [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 4000 }, { x: 0, y: 4000 }];
  assert.deepEqual(C.quadSize(quad, 2000), { w: 1500, h: 2000 });
});

test('black and white keeps dark text dark and an unevenly lit page white', () => {
  const w = 60, h = 20;
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const paper = 120 + x * 2; // shadow on the left
      const ink = x % 20 === 10 && y > 4 && y < 15;
      const v = ink ? paper * 0.4 : paper;
      d.set([v, v, v, 255], (y * w + x) * 4);
    }
  }
  C.enhance(d, w, h, 'bw');
  const px = (x, y) => d[(y * w + x) * 4];
  assert.equal(px(10, 10), 0);
  assert.equal(px(50, 10), 0);
  assert.equal(px(2, 2), 255);
  assert.equal(px(55, 2), 255);
});

test('pages per sheet: cells stay on the page and do not overlap', () => {
  for (const n of [2, 4, 6, 9, 16]) {
    const { pageW, pageH, cells } = C.nupLayout(n, { margin: 18, gap: 8 });
    assert.equal(cells.length, n);
    for (const c of cells) {
      assert.ok(c.x >= 17.9 && c.y >= 17.9 && c.x + c.w <= pageW - 17.9 && c.y + c.h <= pageH - 17.9, `${n}: cell off page`);
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = cells[i], b = cells[j];
        assert.ok(a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6, `${n}: overlap`);
      }
    }
  }
  assert.ok(C.nupLayout(2).pageW > C.nupLayout(2).pageH, '2-up is landscape');
  assert.ok(C.nupLayout(4).pageH > C.nupLayout(4).pageW, '4-up is portrait');
  assert.throws(() => C.nupLayout(3));
});

test('cells are listed in reading order', () => {
  const { cells } = C.nupLayout(4);
  assert.ok(cells[0].y === cells[1].y && cells[0].x < cells[1].x);
  assert.ok(cells[2].y > cells[0].y);
});

test('passport sheet counts: 35x45 mm photos on 4x6 inch and A4', () => {
  assert.equal(C.photoGrid({ sheetW: 152.4, sheetH: 101.6, photoW: 35, photoH: 45, gap: 2, margin: 3 }).positions.length, 8);
  const a4 = C.photoGrid({ sheetW: 210, sheetH: 297, photoW: 35, photoH: 45, gap: 2, margin: 5 });
  assert.equal(a4.positions.length, 30);
  assert.throws(() => C.photoGrid({ sheetW: 30, sheetH: 30, photoW: 35, photoH: 45, gap: 2, margin: 3 }));
});

test('ID card sides print at real card size, centred, front above back', () => {
  const { front, back, pageW } = C.idCardLayout();
  close(front.w, C.mm(85.6), 1e-6);
  close(front.h, C.mm(53.98), 1e-6);
  close(front.x + front.w / 2, pageW / 2, 1e-6);
  assert.ok(front.y + front.h < back.y);
});

test('bill totals are exact to the paisa', () => {
  const t = C.billTotals([{ qty: 3, price: 0.1 }, { qty: 2, price: 19.99 }], { discount: 0.28, taxPercent: 18 });
  assert.equal(t.subtotal, 4028);
  assert.equal(t.discount, 28);
  assert.equal(t.tax, 720);
  assert.equal(t.total, 4720);
});

test('bill totals ignore blank rows and never go negative', () => {
  const t = C.billTotals([{ qty: '', price: '' }, { qty: '2', price: '5' }], { discount: 100 });
  assert.equal(t.subtotal, 1000);
  assert.equal(t.discount, 1000);
  assert.equal(t.total, 0);
});

test('UPI link carries the id, exact amount and note, and rejects a bad id', () => {
  const uri = C.upiUri({ vpa: 'shop@okaxis', name: 'A & B Prints', paise: 4720, note: 'Bill 12' });
  const u = new URL(uri);
  assert.equal(u.protocol, 'upi:');
  assert.equal(u.searchParams.get('pa'), 'shop@okaxis');
  assert.equal(u.searchParams.get('pn'), 'A & B Prints');
  assert.equal(u.searchParams.get('am'), '47.20');
  assert.equal(u.searchParams.get('cu'), 'INR');
  assert.equal(C.upiUri({ vpa: 'not-an-id', paise: 100 }), null);
});

test('signature clean-up keeps ink, clears paper and finds the ink bounds', () => {
  const w = 10, h = 6;
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) d.set([205, 200, 190, 255], i * 4);
  for (const [x, y] of [[3, 2], [4, 2], [5, 3]]) d.set([30, 30, 60, 255], (y * w + x) * 4);
  C.cleanSignature(d, { strength: 50, ink: 'black', background: 'transparent' });
  assert.equal(d[3], 0);
  assert.deepEqual([...d.slice((2 * w + 3) * 4, (2 * w + 3) * 4 + 4)], [0, 0, 0, 255]);
  assert.deepEqual(C.inkBounds(d, w, h), { x: 3, y: 2, w: 3, h: 2 });
});
