// The signature page promises no ads or analytics. The hosting edge can inject trackers that are
// served from our own domain, so "same origin" is not enough: only /assets/ may load or send.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSiteServer } from '../server.mjs';

const html = fs.readFileSync(new URL('../tools/pdf/verify-signature/index.html', import.meta.url), 'utf8');
const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] || '';
const directives = Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([name, ...values]) => [name, values]));

// Whether a CSP source list lets a URL through (only the forms this policy uses).
function allows(name, url) {
  const list = directives[name] || directives['default-src'];
  const u = new URL(url);
  return list.some((source) => {
    if (source === "'self'") return u.origin === 'https://toolshoppy.com';
    const m = source.match(/^(https?):\/\/([^/:]+)(?::\*)?(\/.*)$/);
    if (!m) return false;
    const pathOk = m[3].endsWith('/') ? u.pathname.startsWith(m[3]) : u.pathname === m[3];
    return u.protocol === `${m[1]}:` && u.hostname === m[2] && pathOk;
  });
}

test('trackers served from our own domain cannot load or send', () => {
  const blocked = ['https://toolshoppy.com/8auj/', 'https://toolshoppy.com/8auj/ga/g/c?v=2', 'https://toolshoppy.com/cdn-cgi/rum', 'https://static.cloudflareinsights.com/beacon.min.js', 'https://www.googletagmanager.com/gtag/js'];
  for (const url of blocked) {
    for (const name of ['default-src', 'script-src', 'connect-src', 'img-src']) assert.equal(allows(name, url), false, `${name} ${url}`);
  }
  assert.deepEqual(directives['frame-src'], ["'none'"]);
});

test('everything the page needs is still allowed', () => {
  for (const origin of ['https://toolshoppy.com', 'http://localhost:3000']) {
    assert.ok(allows('script-src', `${origin}/assets/js/counter/verify-signature.mjs?v=2`));
    assert.ok(allows('script-src', `${origin}/assets/libs/pkijs.bundle.mjs`));
    assert.ok(allows('style-src', `${origin}/assets/css/main.css?v=14`));
    assert.ok(allows('default-src', `${origin}/assets/icons/sprite.svg`));
    assert.ok(allows('default-src', `${origin}/assets/fonts/Inter-latin.woff2`));
    assert.ok(allows('img-src', `${origin}/favicon.ico?v=2`));
    assert.ok(allows('manifest-src', `${origin}/manifest.json`));
    assert.ok(allows('worker-src', `${origin}/sw.js`));
  }
});

// The edge inserts its tags above the <meta> policy, which therefore cannot govern them.
// Only a response header covers the whole document.
test('the server sends the same policy as a header, on that page only', async () => {
  const server = createSiteServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const method of ['GET', 'HEAD']) {
      const res = await fetch(`${base}/tools/pdf/verify-signature/`, { method });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('content-security-policy'), csp, method);
      await res.text();
    }
    for (const route of ['/', '/tools/pdf/scan-to-pdf/', '/tools/pdf/']) {
      const res = await fetch(base + route);
      assert.equal(res.headers.get('content-security-policy'), null, route);
      await res.text();
    }
  } finally {
    server.close();
  }
});
