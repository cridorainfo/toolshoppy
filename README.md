# ToolShoppy Print

Shops install it from https://toolshoppy.com/print-shop/ (that page has the full setup guide). To build the installer: `npm test`, then `npm run package` on 64-bit Windows.

A small web app that runs on your shop laptop. Customers scan a QR code, upload files, see the page count and price, pay by UPI, and you approve the order to print it on your printer.

## Online orders (1.3.0)

Online orders are off by default. In Settings, enable **Accept online orders**, save, wait for Relay connected and print the **online QR poster**. Customers use mobile data or any Wi-Fi. **Pause online orders** stops new uploads. **Get a new link** invalidates the previous QR for new orders while existing orders continue.

Online PDF/JPG/PNG/WebP files pass through ToolShoppy's Railway relay to this PC over HTTPS. The PC calculates pages and prices. Staff approval is always required, even when Wi-Fi auto-print is enabled. The service never confirms UPI payment. Online files and order details expire six hours after first upload; shops cannot extend that. Startup deletes expired files before work resumes. Copies saved elsewhere and printed pages are outside cleanup. An offline PC can only delete when it starts again.

The dashboard and Wi-Fi customer server are never forwarded by the relay. All relay connections are outbound. The bundled default relay URL is the Railway HTTPS hostname; developers can set RELAY_URL. Local test relays may use loopback HTTP only. Keep DATA_DIR temporary for tests and never inspect the real shop data folder.

## Start it

Double-click **start.bat** (or run `npm start`). It opens the admin page.

1. **First time only:** on the laptop, open http://localhost:3000/admin and set your admin password. (Setup is only allowed from the laptop itself.)
2. Go to **Settings**: enter your UPI ID, check the prices, press **Use these** or pick your printers (paper, tray, scaling and both sides are set per printer), and save.
3. Turn off **Test mode** (it is on at first and sends nothing to the printer, test pages included), then click the test buttons and check the pages that come out.
4. Open the **QR code** tab and print the poster. Stick it in the shop.

Windows will ask to allow Node.js through the firewall the first time. Choose **Private networks**, otherwise customers' phones cannot reach the laptop.

## How an order works

1. Customer scans the QR, adds PDF / photos (Word, PowerPoint, Excel too if LibreOffice is installed).
2. The app counts pages and shows the price per file and the total. Per file they choose: B&W or colour (only if a colour printer is set), one side or both sides, number of copies.
3. They tap **Pay with UPI**. Their UPI app opens with your ID, the exact amount and a note like `Print PS-4821`. They pay, return to the page, tap **I have paid**.
4. The order appears on your dashboard under **Needs approval** (with a beep). Check your UPI app for that amount and note, preview the files if you like, then tap **Approve & print**.
5. The customer's page updates live: Waiting, Printing, Ready to collect.

Customers paying in cash: find the order under "Customer is paying" and tap **Mark paid (cash)**, then approve.

## Important: payment is not verified automatically

A personal UPI ID cannot tell this app that money arrived. "I have paid" is the customer's claim. That is why the default is that **you approve every order after checking your UPI app**. If you turn that off in Settings, anyone can print for free by tapping the button.

To get automatic confirmation you need a payment gateway (for example Razorpay, Cashfree, PhonePe Business). That is a different integration and needs its own account.

Also, some UPI apps limit or decline payment links to personal IDs. Test with your own phone and each app (GPay, PhonePe, Paytm) before opening the shop. The QR on the payment screen is the fallback.

## Settings (admin only)

- **Payment:** UPI ID, name shown in the UPI app, shop name.
- **Prices:** per page for B&W / colour, one side / both sides.
- **Approval and printing:** require approval or auto-print, test mode, B&W, colour and optional dedicated duplex printer assignments, each with paper, tray and scaling settings.
- **Customer link and QR:** uses the laptop's Wi-Fi address by default. If the laptop has several networks, pick the right one. You can also paste a fixed address or a tunnel link.
- **Files and privacy:** size and page limits. Uploaded files are deleted this many hours after an order finishes (default 6). Unfinished carts are deleted after 2 to 3 hours.
- **Logins:** admin password, and an optional **staff PIN**. Staff can see orders, approve, reject, reprint and mark cash payments, but cannot open Settings.

## Scanning

The **Scan** tab uses the Windows scanner driver (WIA): glass or feeder, colour or grayscale, then save or print. Scans are deleted like customer files.

## Installable dashboard

On the shop computer the dashboard can be installed from the browser (**Install app**). Phones on the Wi-Fi use it in the browser, because installing needs `localhost` or HTTPS.

## Good to know

- The Wi-Fi QR requires the same local network. The separate online QR works over mobile data. Keep the laptop awake; online mode needs internet.
- Both-sides printing needs a printer that supports duplex. The app sends the choice to the printer driver.
- **Printers:** install them in Windows first, then choose them in Settings. One-sided B&W and colour files use their respective assignments. Both-sides files use the dedicated duplex printer when assigned; leaving it empty preserves the B&W/colour routing. Select the same printer in all three assignments to use one machine for everything. A dedicated monochrome duplex printer disables colour duplex; enable its colour-support option only if the device can print colour. With **No colour printing**, customers are not offered colour.
- Word/PowerPoint/Excel: install LibreOffice (free) on the laptop. PDFs and photos work without it.
- Everything is stored in the `data` folder (settings, orders, temporary PDFs). Order history is kept 60 days.
- Printing is done with SumatraPDF, bundled in the `pdf-to-printer` package.

## Tests

```
npm test
```

Starts the real server on a temporary folder and runs the full flow: upload, page counts, pricing, UPI link, paid claim, approval, printing, failure and reprint, staff PIN limits, security checks.
