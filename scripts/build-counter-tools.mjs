#!/usr/bin/env node
/**
 * Builds the counter-tool pages from scripts/counter-tools/specs.mjs, then registers them in
 * the homepage catalog, their category hubs and the sitemap.
 *
 * Kept separate from build-new-tools.mjs on purpose: that older generator emits an outdated
 * page shell and would undo later design changes on pages that are already live.
 *
 * Idempotent. Run:  npm run build:counter
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import specs from './counter-tools/specs.mjs';
import { renderCounterPage } from './counter-tools/render.mjs';
import renderPrintShop from './counter-tools/print-shop.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const writeIfChanged = (f, text) => {
  const full = path.join(ROOT, f);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  if (fs.existsSync(full) && fs.readFileSync(full, 'utf8') === text) return 0;
  fs.writeFileSync(full, text);
  return 1;
};

let pages = 0;
for (const spec of specs) pages += writeIfChanged(`${spec.path.slice(1)}index.html`, renderCounterPage(spec));
writeIfChanged('print-shop.html', renderPrintShop());

// ---------- homepage catalog ----------
let home = read('index.html');
const EOL = home.includes('\r\n') ? '\r\n' : '\n';
const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const line = (s) => {
  const e = s.catalog;
  return `    { id: ${q(e.id)}, href: ${q(s.path)}, cat: ${q(e.cat)}, name: ${q(e.name)}, icon: ${q(e.icon)}, tile: ${q(e.tile)}, title: ${q(e.title)}, desc: ${q(e.desc)}${e.badge ? `, badge: ${q(e.badge)}` : ''}${e.akshaya ? ', akshaya: true' : ''} }`;
};
const missing = specs.filter((s) => !home.includes(`id: '${s.catalog.id}'`));
if (missing.length) {
  const start = home.indexOf('const liveTools = [');
  const end = home.indexOf(`${EOL}  ];`, start);
  if (start < 0 || end < 0) throw new Error('Cannot find the homepage tool catalog.');
  const before = home.slice(0, end).replace(/,?\s*$/, '');
  home = `${before},${EOL}${missing.map(line).join(`,${EOL}`)}${home.slice(end)}`;
}
// New PDF tools need a position in the fixed PDF ordering, otherwise they sort to the very top.
const newPdf = specs.filter((s) => s.catalog.cat === 'pdf').map((s) => s.catalog.id);
home = home.replace(/const pdfOrder = \[([^\]]*)\];/, (all, list) => {
  const ids = list.split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
  for (const id of newPdf) if (!ids.includes(id)) ids.push(id);
  return `const pdfOrder = [${ids.map(q).join(', ')}];`;
});
writeIfChanged('index.html', home);

// ---------- category hubs ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
for (const cat of new Set(specs.map((s) => s.catalog.cat))) {
  const file = `tools/${cat}/index.html`;
  let hub = read(file);
  const nl = hub.includes('\r\n') ? '\r\n' : '\n';
  for (const s of specs.filter((x) => x.catalog.cat === cat)) {
    if (hub.includes(`href="${s.path}"`)) continue;
    const e = s.catalog;
    const card = [
      `      <a class="tool-card" href="${s.path}">`,
      `        <div class="icon"><span class="icon-tile icon-tile--${e.tile}"><svg class="icon-svg" width="24" height="24" aria-hidden="true"><use href="/assets/icons/sprite.svg#${e.icon}"></use></svg></span></div>`,
      `        <h3>${esc(e.title)}</h3>`,
      `        <p>${esc(e.desc)}</p>`,
      '      </a>',
    ].join(nl);
    // Insert after the last existing card of the grid.
    const cards = [...hub.matchAll(/<a class="tool-card" href="[^"]+">[\s\S]*?<\/a>/g)];
    if (!cards.length) throw new Error(`No tool cards found in ${file}`);
    const last = cards[cards.length - 1];
    const at = last.index + last[0].length;
    hub = hub.slice(0, at) + nl + card + hub.slice(at);
  }
  // The hub's structured data lists the same tools as its cards.
  hub = hub.replace(/(<script type="application\/ld\+json">\s*)([\s\S]*?)(\s*<\/script>)/g, (all, open, body, close) => {
    const data = JSON.parse(body);
    if (data['@type'] !== 'CollectionPage') return all;
    const list = data.mainEntity.itemListElement;
    let changed = false;
    for (const s of specs.filter((x) => x.catalog.cat === cat)) {
      const url = `https://toolshoppy.com${s.path}`;
      if (list.some((item) => item.url === url)) continue;
      list.push({ '@type': 'ListItem', position: list.length + 1, name: s.catalog.title, url });
      changed = true;
    }
    return changed ? open + JSON.stringify(data, null, 2).split(String.fromCharCode(10)).join(nl) + close : all;
  });
  writeIfChanged(file, hub);
}

for (const script of ['prerender-home.mjs', 'regenerate-sitemap.mjs']) {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', script)], { cwd: ROOT, stdio: 'inherit' });
}
console.log(`Counter pages written: ${pages}/${specs.length}. Catalog entries added: ${missing.length}.`);
