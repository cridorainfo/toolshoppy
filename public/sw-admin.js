// Makes the dashboard installable and explains when the print server is not running.
// Nothing is cached: orders and settings must always come from the server.
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ToolShoppy Print</title>'
    + '<body style="font-family:system-ui;padding:32px;max-width:32em;margin:auto"><h1>The print server is not running</h1>'
    + '<p>Start <b>ToolShoppy Print</b> from the desktop shortcut, then reload this page.</p></body>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )));
});
