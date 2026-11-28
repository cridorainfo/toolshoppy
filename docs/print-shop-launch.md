# ToolShoppy Print: launch and vendor onboarding checklist

The public setup guide for vendors is https://toolshoppy.com/print-shop/. This file is for whoever runs ToolShoppy.

## 1. Publish the installer (needed for each new version)

The app's source is on the `print-app` branch. The installer is a file on the `downloads` branch, and the site links to it directly.

1. In the print app folder: raise the version in `package.json`, run `npm test`, then `npm run package`. Note the size and SHA-256 it prints.
2. Commit and push the source to `print-app`.
3. Replace `ToolShoppy-Print.zip` on the `downloads` branch (keep the name), update the version and SHA-256 in that branch's README, commit and push.
4. Here, update `VERSION`, `SIZE_MB` and `SHA256` in `scripts/counter-tools/print-shop.mjs`, run `npm run build:counter`, commit and push `master`.
5. Open https://toolshoppy.com/print-shop/ and check the version and the download.

Do not delete the `downloads` branch. Every version stays in Git history at about 55 MB, and GitHub refuses single files over 100 MB, so move to GitHub Releases if releases become frequent or the file grows.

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
3. Settings: UPI ID, prices, printers, then test mode off, print the test pages and save. Test pages do not print while test mode is on.
4. Print the QR poster and write the Wi-Fi name and password on it.
5. Do one real order with them watching, including checking the UPI app before approving.
6. Show them the limits: the app cannot confirm payment, and "Printed" only means Windows accepted the job.

## Known limits

- The installer is not code-signed, so Windows shows a warning.
- Customers must be on the shop network.
- Signature checking does not check certificate revocation.
- The print app has no automatic updates.
