# ToolShoppy Print: launch and vendor onboarding checklist

The public setup guide for vendors is https://toolshoppy.com/print-shop/. This file is for whoever runs ToolShoppy.

## 1. Publish the installer (needed for each new version)

1. In the print app folder: `npm test`, then `npm run package`. The result is `dist/ToolShoppy-Print.zip`.
2. On GitHub, open this repository, then Releases, then "Draft a new release".
3. Tag `print-v<version>` (example `print-v1.1.0`), title `ToolShoppy Print <version>`.
4. Attach the file. Its name must stay exactly `ToolShoppy-Print.zip`.
5. Mark it as the latest release and publish.
6. Open https://toolshoppy.com/print-shop/ and check that the download button is active and shows the version.

The download button always points at the latest release, so do not publish other releases in this repository as "latest" without that file.

## 2. Before inviting vendors

- [ ] Install on a clean Windows 10 or 11 computer using only the download.
- [ ] Print the black and white test page on a real printer with test mode off.
- [ ] Check both-sides printing, the chosen paper size and tray.
- [ ] If there is a colour printer, print a colour order.
- [ ] Order from a real phone and pay with GPay, PhonePe and Paytm.
- [ ] Scan one page from the glass and several from the feeder.
- [ ] Check a real e-Aadhaar and a real state certificate on Verify PDF Signature, using documents you are allowed to open.
- [ ] Scan to PDF and ID card on an Android phone and an iPhone.

## 3. Onboarding one vendor

1. Send them https://toolshoppy.com/print-shop/. There is no signup and no fee.
2. Install together: download, extract, `Install.cmd`, allow the firewall on private networks.
3. Settings: UPI ID, prices, printers, test pages, then test mode off.
4. Print the QR poster and write the Wi-Fi name and password on it.
5. Do one real order with them watching, including checking the UPI app before approving.
6. Show them the limits: the app cannot confirm payment, and "Printed" only means Windows accepted the job.

## Known limits

- The installer is not code-signed, so Windows shows a warning.
- Customers must be on the shop network.
- Signature checking does not check certificate revocation.
- The print app has no automatic updates.
