# ToolShoppy — Claude Code Instructions

## Project
Building toolshoppy.com — a global free utility tool platform.
Competitor: iLovePDF, Smallpdf, SmallPDF.
Goal: Beat them on UX, speed, privacy, and India/Gulf localisation.

## Folder
`C:\Users\Lagari A\Desktop\IDEAS\toolshoppy`

## Hosting (do not confuse with Cloudflare Pages)
- **Production:** Railway service `toolshoppy` (`npm start` → `node server.mjs`, listens on `PORT`), domain behind Cloudflare DNS/proxy. The runtime serves static files; tool processing remains in the browser.
- **Live data API:** `server.mjs` also serves `/api/rates` and `/api/fuel` from [`lib/`](lib/) (Goodreturns, DahabPulse, gold-api, Frankfurter), cached in memory and refreshed every 5 min. The Cloudflare code in `functions/` and `worker/` is legacy and not deployed. `api/*.json` are only the offline fallback snapshots the pages use if the API is down. If Goodreturns changes its markup, `scripts/live-api.test.mjs` and the 502 path make it fail visibly instead of showing wrong prices.
- **Asset cache-busting:** the service worker serves `?v=` assets cache-first, so bump the `?v=N` on every page whenever you change a shipped `.js`/`.css` (and bump `CACHE_NAME` in `sw.js` for shell changes).
- **GA4 is always deferred; AdSense has two modes** ([`scripts/lib/page-policy.mjs`](scripts/lib/page-policy.mjs) `ADSENSE_MODE`). GA4 loads from [`assets/js/third-party.js`](assets/js/third-party.js) ~1.5s after `load`; pages keep only the inline `dataLayer`/`gtag()` stub. Never re-add `<script async src=…gtag/js>`. AdSense is `static` while the review is pending (the `adsbygoogle.js` tag sits in the `<head>` of every ad-eligible page so Google's reviewer sees it in raw HTML); after approval run `node scripts/apply-page-policy.mjs deferred` to load it on first interaction instead (~10–15 Lighthouse points). Pages also carry `<meta name="google-adsense-account">`. `.ad-slot > ins.adsbygoogle` must keep `width:100%` (flex parent collapses it to 0px and AdSense then refuses to fill).
- **Ad-free pages (policy):** category hubs, About/Contact/Privacy/Terms, blog index, 404/search, and the 28 Kerala district rate pages (those are also `noindex, follow` and out of the sitemap — they repeat the statewide rate). Defined in `page-policy.mjs`, applied by `scripts/apply-page-policy.mjs` (last step of `npm run build:tools`), which also puts the About/Contact/Privacy/Terms footer on every page. Do not add ads or AdSense tags to these; `ads.js`/`third-party.js` also refuse on `<meta name="ts-ads" content="off">` and `noindex`. `npm run audit:adsense` reports content depth, footer links and policy-page disclosures.
- **Generated pages:** `npm run build:tools` writes the newer tool pages (`scripts/new-tools/*.mjs` via `scripts/lib/tool-page.mjs`) and the `/tools/image/compress/{20,50,100,200}kb/` landing pages (reusing the real compressor), registers them in the homepage `liveTools` catalog, then refreshes hubs, the prerendered home grid and the sitemap. Edit the specs, not the generated HTML. Shared logic lives in `assets/js/tools-lib.js` (unit-tested in `scripts/tools-lib.test.mjs`). Test with `npm run check:seo` plus `node --test scripts/*.test.mjs`.
- **Size targeting must never overshoot:** `TS.canvasToTargetSize` returns the largest encoding ≤ the limit (smallest only if nothing fits); callers then shrink pixels. Forms reject files over their limit — see `scripts/target-size.test.mjs`.
- **Redirects:** legacy aliases and headers are in [`serve.json`](serve.json). `server.mjs` also reads each HTML canonical to normalize slash, index and HTML variants in one hop, preserving query strings. Netlify-style `_redirects` is ignored and must not be reintroduced.
- **Trends cron:** separate Railway service using [`railway.cron.toml`](railway.cron.toml) (never a root `railway.toml`).

## Core Rules for Every File You Build

1. **Pure static HTML/CSS/JS** — no React, no Node, no build step
2. **Client-side only** — files must never leave the user's browser
3. **Mobile-first** — design for 375px width first, scale up
4. **SEO on every page** — full meta tags, OG tags, structured data (WebApplication schema)
5. **Ad slots on every tool page** — 4 placements: top leaderboard, right sidebar, in-content, sticky footer mobile
6. **Trust badge on every tool** — "🔒 Your files never leave your device"
7. **Performance** — target 95+ Lighthouse, no external fonts, lazy load images
8. **No signup, no login, no email required** — ever

## Design System

Premium true-red palette (switched from crimson/rose-gold to a true-red brand-600 family in Aug 2026, matching the reference redesign). Full source of truth is [`assets/css/main.css`](assets/css/main.css) `:root` — copy from there, not from this snippet, if the two ever drift.

```css
:root {
  --primary: #DC2626;
  --primary-dark: #B91C1C;
  --primary-darker: #991B1B;
  --primary-tint: #FEF2F2;
  --accent: #F59E0B;
  --success: #10B981;
  --bg: #FAF9FA;
  --card: #FFFFFF;
  --text: #1E293B;
  --text-muted: #64748B;
  --border: #E2E8F0;
  --shadow: 0 1px 3px rgba(0,0,0,0.08);
  --shadow-premium: 0 12px 30px -10px rgba(225,29,72,0.16);
  --radius: 16px;
}
font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
```

**Dark mode**: every page supports a light/dark toggle via `[data-theme="dark"]` on `<html>`, persisted in `localStorage` under `ts-theme` and applied pre-paint by a tiny inline script in `<head>` (to avoid a flash of the wrong theme) — see `index.html` for the pattern. `assets/js/core.js` exposes `TS.toggleTheme()`, wired to a `.theme-toggle` button in the header (self-hosted `sun`/`moon` icons in `assets/icons/sprite.svg`). When adding new components, use CSS custom properties (`var(--card)`, `var(--border)`, etc.) rather than hardcoded hex so they respond to dark mode automatically — see the `:root[data-theme="dark"]` overrides in `main.css` for hardcoded colors that needed explicit dark variants (drop-zone gradient, icon-tile pastels, trust-badge, pdf-tile hover states).

Cards, buttons, chips, and tool-page components (`.tool-card`, `.btn`, `.filter-chip`, `.drop-zone`, `.pdf-tile`, etc.) are defined once in `main.css` and reused everywhere — do not redefine card/button styles inline on a per-page basis.

## Ad Slot Template (paste in every tool page)

```html
<!-- Ad: Top Leaderboard -->
<div class="ad-slot ad-top">
  <ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-XXXXXXXX" data-ad-slot="XXXXXXXX" data-ad-format="auto" data-full-width-responsive="true"></ins>
</div>

<!-- Ad: Sidebar Rectangle -->
<div class="ad-slot ad-sidebar">
  <ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-XXXXXXXX" data-ad-slot="XXXXXXXX" data-ad-format="rectangle"></ins>
</div>

<!-- Ad: Sticky Footer Mobile -->
<div class="ad-slot ad-sticky-footer">
  <ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-XXXXXXXX" data-ad-slot="XXXXXXXX" data-ad-format="auto"></ins>
</div>

<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
```

## SEO Template (paste in every tool page)

```html
<title>[Tool Name] Free Online — No Signup | ToolShoppy</title>
<meta name="description" content="[Tool description]. 100% free, no signup, files never leave your device. Works on mobile.">
<link rel="canonical" href="https://toolshoppy.com/tools/[path]/">
<meta property="og:title" content="[Tool Name] — ToolShoppy">
<meta property="og:description" content="[Tool description]">
<meta property="og:image" content="https://toolshoppy.com/assets/img/og-[tool].jpg">
<meta property="og:url" content="https://toolshoppy.com/tools/[path]/">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "WebApplication",
  "name": "[Tool Name]",
  "url": "https://toolshoppy.com/tools/[path]/",
  "description": "[Description]",
  "applicationCategory": "UtilitiesApplication",
  "operatingSystem": "Any",
  "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" }
}
</script>
```

## Build Order

### Session 1 — Build this first:
`index.html` — Homepage with tool grid

### Session 2:
`tools/image/compress/index.html` — Image compressor (exact KB targeting)

### Session 3:
`tools/image/govt-photo/index.html` — Govt form photo resizer (PSC/UPSC/PAN presets)

### Session 4:
`tools/image/convert/index.html` — Image format converter (HEIC→JPG etc.)

### Session 5:
`tools/rates/gold-rate/index.html` — Kerala + India + UAE gold rate

### Session 6 — NEXT (trend-driven, see README.md "Trend-Driven Priorities"):
`tools/pdf/word-to-pdf/index.html` and `tools/pdf/pdf-to-word/index.html` — highest untapped search volume found in Google Trends analysis (Jul 2026). Word→PDF via `mammoth.js` (docx→HTML) + `pdf-lib`; PDF→Word via `pdf.js` text extraction + `docx` library. Ship both together since they share the same UI shell.

### Session 7 (already live — PDF Merge, PDF Password Protect built ahead of schedule):
`tools/pdf/compress/index.html` — PDF Compress, moved up in priority (trends: "pdf file compression" interest 78)

### Session 8 (trend-driven, NEW — not in original plan):
`tools/pdf/editor/index.html` — Free PDF Editor (annotate). Canvas overlay on `pdf.js` render + `pdf-lib` save: add text, shapes, signature, redact/whiteout, reorder/delete pages. Trends show 90-100 sustained interest on "free online pdf editor" variants — do not attempt full WYSIWYG text re-flow, that's not feasible client-side-only.

### Session 9 (trend-driven, NEW — pairs with live PDF Password Protect):
`tools/pdf/unlock/index.html` — Unlock/remove PDF password. Reuse `pdf-crypt.js` in reverse (decrypt given a known password).

### Sessions 10–12:
Remaining PDF suite (split, image-to-pdf, pdf-to-image)

## File Naming Convention
- All lowercase, hyphens not underscores
- Each tool is `tools/[category]/[tool-name]/index.html`
- Assets in `/assets/css/`, `/assets/js/`, `/assets/img/`

## What NOT to do
- No jQuery (vanilla JS only)
- No Bootstrap (custom CSS only)
- No React/Vue/Angular
- No server-side code
- No file upload to any server
- No popups or interstitials (AdSense policy)
- No video downloader tools (copyright / AdSense ban risk)

## AdSense go-live runbook
1. Keep the AdSense script in page `<head>` while the review is pending (`static` mode, already applied); once approved, optionally switch to `deferred` mode (see Hosting above).
2. After AdSense approval, create 4 units in the AdSense dashboard:
   - Top leaderboard (responsive)
   - Sidebar rectangle (300×250)
   - In-content (responsive)
   - Sticky footer mobile (responsive)
3. Paste the unit slot IDs into [`assets/js/ad-config.js`](assets/js/ad-config.js) (`slots.top`, `slots.sidebar`, `slots.incontent`, `slots.stickyFooterMobile`).
4. Redeploy — [`assets/js/ads.js`](assets/js/ads.js) injects real `<ins class="adsbygoogle">` units site-wide automatically.
5. Until slot IDs are set, reserved-height placeholders keep CLS stable and Auto ads can still serve.

## GA4 go-live
1. Create a GA4 property and copy the Measurement ID (`G-XXXXXXXX`).
2. Set `window.TS_GA_ID` in [`assets/js/ga-config.js`](assets/js/ga-config.js).
3. Redeploy — [`assets/js/analytics.js`](assets/js/analytics.js) loads gtag and exposes `TSAnalytics.track()`.

## Icons
- Self-hosted Tabler Icons (MIT) sprite at `/assets/icons/sprite.svg`
- Usage: `<svg class="icon-svg" aria-hidden="true"><use href="/assets/icons/sprite.svg#lock"></use></svg>`
- Do not use emoji icons on new pages.

## Counter tools and print shop page
- Edit `scripts/counter-tools/specs.mjs` (copy) or `assets/js/counter/*` (behaviour), then run `npm run build:counter` and `npm run test:counter`.
- Do not run `npm run build:tools` without checking its diff: its older page shell undoes later design changes on live pages.
- `/tools/pdf/verify-signature/` must stay free of ads, analytics and cross-origin requests (see its CSP).
- `assets/libs/pkijs.bundle.mjs` is pkijs 4.0.1 + asn1js 4.1.0 bundled with esbuild; roots are in `assets/js/sigverify/cca-roots.mjs`.
- ToolShoppy Print (the Windows app) lives on the `print-app` branch of this repo (local folder `E:\Personal\print-shop`); its installer `ToolShoppy-Print.zip` is on the `downloads` branch. Release steps: `docs/print-shop-launch.md`. It uses this site's design tokens, font, icons and logo.

## Online print orders exception (1.3.0)
Online print orders alone may upload PDF/photo files through the separate Railway relay to a shop PC. This is the authorized exception to client-side-only, no server-side code and no uploads. Other tools remain local. The relay source lives on branch `relay`, outside the website checkout. Shops use outgoing HTTPS polling; online files and order details have a fixed six-hour upload-time expiry, including cleanup before startup. Never inspect or modify `E:\Personal\print-shop\data`; use a temporary DATA_DIR for tests. Use `npm run build:counter`, never `build:tools`.
