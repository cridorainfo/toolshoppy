# Online print orders release — 28 November 2026

## Changed

ToolShoppy Print 1.3.0 adds optional online orders through a separate Railway relay. Online orders default to disabled, always require staff approval, reuse local pricing and printing, and have a separate QR poster. Pause and rotate-link controls are available in Settings. PDFs and supported photos are limited to 25 MB each and ten files per order. The relay and shop enforce six-hour expiry from the first upload; the shop cleans expired files before accepting work after restart.

The relay has persistent storage, hashed credentials, authenticated file access, upload limits, retry recovery, startup cleanup, HTTPS and a restrictive response CSP. The website, privacy terms, setup guide and installer documentation describe the online exception to local-only tools.

## Verified

- Shop app: 31 tests passed.
- Relay and app integration: 10 tests passed, including retry recovery, interrupted upload, authorization isolation, mandatory approval, expiry and restart cleanup.
- Website: 116 tests passed with the existing Git-bundled OpenSSL on PATH.
- SEO: 19 checks passed; audit found 156 pages, 126 indexable pages, 126 sitemap entries and no errors.
- Final Windows installer installed into a new temporary directory; its bundled Node runtime served the app successfully with a fresh temporary DATA_DIR.
- Live Railway: health endpoint, persistent upload across service restart, pricing, payment claim, staff approval and simulated printing completed. No real payment or paper printing occurred.
- Customer layout inspected at 375 px. All tests used synthetic files and temporary shop data; the real shop data directory was untouched.

## Deployment

Relay: https://toolshoppy-print-relay-production.up.railway.app

Railway service: toolshoppy-print-relay. Persistent volume: /data. HTTP health check: /health. One replica, sleeping disabled, restart on failure. Source: GitHub cridorainfo/toolshoppy, branch relay. Shop source is on print-app; installer is on downloads; the website is on master.

Installer SHA-256: 0afeb2067b1a932b0db60f38f3f4eed7157cc67c03d31ca12986758bd5d8d297

## Not verified and remaining limits

A real phone, real UPI payment and physical printer need an operator acceptance check. Browser automation inspected the mobile layout, but its file chooser failed with a local file permission error and the in-app browser crashed; the complete upload workflow was verified through live HTTP instead. The installer is not code-signed. Windows may ask for firewall permission.

The bundled relay address is the Railway domain. The planned print.toolshoppy.com custom domain is not configured; this release does not require it. DNS outside Railway was not changed.

Offline PCs delete expired files on their next startup. Files manually copied or printed by a shop cannot be remotely erased. The service uses HTTPS, not end-to-end encryption. Physical printing cannot guarantee exactly-once execution after a machine or printer failure; staff must inspect before reprinting. Privacy text has not received legal review.

## Browser follow-up — 29 November 2026, version 1.3.1

The earlier browser-upload limitation is resolved: the browser file chooser worked in this session. Completed the customer and shop workflow against the live Railway relay using a fresh temporary shop and synthetic PDF/PNG files. Verified PDF upload, photo conversion, copies/duplex repricing (one PDF, two duplex copies = INR 3), checkout, payment claim, mandatory staff approval even with Wi-Fi auto-approval enabled, automatic dashboard refresh, customer completion, session recovery after reload, cash recording followed by separate approval, and pause propagation. All printing was simulated; no money moved and real shop data was untouched.

Found and corrected a reproducible browser bug: a permanently rejected upload remained at the front of the pending queue, blocking subsequently selected valid files. Permanent file validation failures now report the filename and skip that item; temporary failures remain retryable without resending successful files or changing the upload operation ID. Retested a mixed invalid/valid selection through approval and completion in the live browser.

Also clarified that the approval toggle controls Wi-Fi orders only, corrected the cash-payment approval notice, removed the misleading printer-sent toast, and corrected singular page counts. Browser verified the cash notice and customer completion; inspected the dark theme. The in-app browser does not support native prompt(), so the optional rejection dialog was not verified through this browser; server-side rejection remains covered by the existing app tests.

Validation: 31 shop tests and 12 relay/client/integration tests passed. Added regression coverage for permanent rejection recovery and interrupted-upload retries. The final 1.3.1 installer was installed into a fresh temporary folder and its bundled runtime was smoke-tested. The website was regenerated with build:counter and the new installer checksum.

Installer SHA-256: 611148f67167098a1296bd9239f9a5caa0130921f899a5fd2d0ca7575c4cbb13

Real hardware printing, physical-phone UPI application handoff and actual payment remain operator acceptance checks. The browser flow itself is now verified end to end.
