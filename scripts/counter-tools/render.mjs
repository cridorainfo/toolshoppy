// Page shell for the counter tools. Mirrors the markup of the current live tool pages.
import { ADSENSE_MODE, ADSENSE_TAG, CONSENT_TAG, siteFooter } from '../lib/page-policy.mjs';

const ORIGIN = 'https://toolshoppy.com';
const GA_ID = 'G-PNN1LM2D9Q';
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (o) => JSON.stringify(o, null, 2);
const svg = (id, size = 24, cls = 'icon-svg') => `<svg class="${cls}" width="${size}" height="${size}" aria-hidden="true"><use href="/assets/icons/sprite.svg#${id}"></use></svg>`;
const AD = (cls) => `<div class="ad-slot ${cls}"><span class="ad-label">Ad</span></div>`;

// Only files under /assets/ may load or send on a "private" page. Plain 'self' is not enough:
// the hosting edge can serve trackers from our own domain. localhost is for local development.
const own = (path) => `https://toolshoppy.com${path} http://localhost:*${path}`;
const ASSETS = own('/assets/');
const PRIVATE_CSP = [
  `default-src ${ASSETS}`,
  `script-src ${ASSETS} 'unsafe-inline'`,
  `style-src ${ASSETS} 'unsafe-inline'`,
  `img-src ${ASSETS} ${own('/favicon.ico')} data: blob:`,
  `connect-src ${ASSETS}`,
  `manifest-src ${own('/manifest.json')}`,
  `worker-src ${own('/sw.js')}`,
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

export function head({ title, description, keywords, path, schemas, isPrivate, adFree, extraCss = [] }) {
  const url = ORIGIN + path;
  const third = isPrivate
    ? `<meta name="ts-ads" content="off">`
    : [adFree ? '<meta name="ts-ads" content="off">' : `<meta name="google-adsense-account" content="ca-pub-1180208702657280">`, CONSENT_TAG, !adFree && ADSENSE_MODE === 'static' ? ADSENSE_TAG : '', '<script defer src="/assets/js/third-party.js?v=3"></script>'].filter(Boolean).join('\n');
  return `<!DOCTYPE html>
<html lang="en" data-theme-enabled>
<head>
${isPrivate ? `<meta http-equiv="Content-Security-Policy" content="${PRIVATE_CSP}">` : `<!-- Google tag (gtag.js) -->
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'});gtag('js',new Date());gtag('config','${GA_ID}');</script>`}
<meta charset="UTF-8">
<script>(function(){try{document.documentElement.setAttribute('data-theme',localStorage.getItem('ts-theme')==='dark'?'dark':'light');}catch(e){}})();</script>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index, follow">
${keywords ? `<meta name="keywords" content="${esc(keywords)}">\n` : ''}<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${ORIGIN}/assets/img/og-image.jpg">
<meta property="og:url" content="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ToolShoppy">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${ORIGIN}/assets/img/og-image.jpg">
<link rel="icon" href="/favicon.ico?v=2" sizes="any">
<link rel="icon" href="/assets/img/favicon.svg?v=2" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/img/icon-192.png?v=2">
<link rel="preload" href="/assets/fonts/Inter-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/main.css?v=14">
<link rel="stylesheet" href="/assets/css/counter.css?v=${path === '/print-shop/' ? '3' : '2'}">
${extraCss.map((c) => `<link rel="stylesheet" href="${c}">\n`).join('')}<link rel="manifest" href="/manifest.json">
<meta name="theme-color" content="#DC2626">
${schemas.map((s) => `<script type="application/ld+json">\n${json(s)}\n</script>`).join('\n')}
${third}
</head>`;
}

export function header() {
  return `<header class="site-header">
  <div class="container">
    <a href="/" class="logo"><img src="/assets/img/logo.webp?v=3" alt="" class="logo-mark" width="28" height="28"> Tool<span>Shoppy</span></a>
    <form class="site-search tool-search" action="/search/" role="search"><input type="search" name="q" placeholder="Find a tool…" aria-label="Search tools"><button type="submit" aria-label="Find tools">${svg('search', 20)}</button></form>
    <button type="button" class="theme-toggle" onclick="TS.toggleTheme()" aria-label="Toggle dark mode">
      ${svg('sun', 24, 'icon-svg theme-icon-sun')}
      ${svg('moon', 24, 'icon-svg theme-icon-moon')}
    </button>
  </div>
</header>`;
}

export function breadcrumbNav(trail) {
  const sep = svg('chevron-right', 14, 'icon-svg crumb-sep');
  const parts = trail.map((t, i) => (i === trail.length - 1 ? `<span class="crumb-current">${esc(t.name)}</span>` : `<a href="${t.href}">${esc(t.name)}</a>`));
  return `<nav class="breadcrumb" aria-label="Breadcrumb">
    <a href="/">${svg('home', 16)} Home</a>
    ${parts.map((p) => `${sep}\n    ${p}`).join('\n    ')}
  </nav>`;
}

export function breadcrumbSchema(trail, path) {
  const items = [{ name: 'Home', item: `${ORIGIN}/` }, ...trail.slice(0, -1).map((t) => ({ name: t.name, item: ORIGIN + t.href })), { name: trail[trail.length - 1].name, item: ORIGIN + path }];
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.item })) };
}

export function faqSchema(faqs) {
  return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
}

export function scripts({ isPrivate, extra = [] }) {
  return [
    '<script src="/assets/js/ad-config.js"></script>',
    '<script src="/assets/js/core.js?v=9"></script>',
    ...(isPrivate ? [] : ['<script src="/assets/js/ga-config.js"></script>', '<script defer src="/assets/js/ads.js?v=9"></script>', '<script defer src="/assets/js/analytics.js"></script>']),
    ...extra,
  ].join('\n');
}

export function renderCounterPage(p) {
  const isPrivate = !!p.private;
  const trail = [...p.trail, { name: p.crumbName }];
  const webApp = {
    '@context': 'https://schema.org', '@type': 'WebApplication', name: p.name, url: ORIGIN + p.path, description: p.description,
    applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
  };
  const ad = (cls) => (isPrivate ? '' : AD(cls));
  const toolScripts = p.module
    ? [`<script type="module" src="/assets/js/counter/${p.js}.mjs?v=2"></script>`]
    : [
      ...p.libs.map((l) => `<script src="${l}"></script>`),
      '<script src="/assets/js/counter-lib.js?v=1"></script>',
      '<script src="/assets/js/counter-ui.js?v=1"></script>',
      '<script src="/assets/js/counter/shared.js?v=1"></script>',
      `<script src="/assets/js/counter/${p.js}.js?v=1"></script>`,
    ];

  return `${head({ title: p.title, description: p.description, keywords: p.keywords, path: p.path, isPrivate, schemas: [webApp, breadcrumbSchema(trail, p.path), faqSchema(p.faqs)] })}
<body class="tool-experience">
${header()}
<main class="tool-page container">
  ${breadcrumbNav(trail)}
  <div class="tool-header">
    <div class="icon-tile icon-tile--lg icon-tile--${p.tile}">${svg(p.icon)}</div>
    <h1>${esc(p.h1)}</h1>
    <p>${esc(p.intro)}</p>
  </div>
  <div class="tool-layout with-sidebar">
    <div class="tool-card-main">
${p.tool}
      <div class="trust-badge">${svg('lock')} ${esc(p.trust)}</div>
    </div>
    <aside class="sidebar">
      ${ad('ad-sidebar')}
${p.sidebar || ''}
    </aside>
  </div>
  ${ad('ad-top')}
  <div class="content-section seo-howto">
    <h2>How to use the ${esc(p.name)}</h2>
    <ol>
${p.steps.map((s) => `      <li>${s}</li>`).join('\n')}
    </ol>
  </div>
${p.sections.map(([h, body]) => `  <section class="content-section">
    <h2>${esc(h)}</h2>
    ${body}
  </section>`).join('\n')}
  ${ad('ad-incontent')}
  <div class="content-section seo-related">
    <h2>Related tools</h2>
    <div class="related-tools">
${p.related.map((r) => `      <a href="${r.href}">
        <span class="icon-tile icon-tile--sm icon-tile--${r.tile}">${svg(r.icon)}</span>
        ${esc(r.title)}
        <span class="related-desc">${esc(r.desc)}</span>
      </a>`).join('\n')}
    </div>
  </div>
  <div class="content-section seo-faq">
    <h2>Frequently asked questions</h2>
${p.faqs.map(([q, a]) => `    <div class="faq-item"><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join('\n')}
  </div>
</main>
${siteFooter(2026)}
${ad('ad-sticky-footer')}
${scripts({ isPrivate, extra: toolScripts })}
</body>
</html>
`;
}
