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
- The Wi-Fi QR requires the shop network. Online QR customers can use mobile data; the PC must be online.
- Signature checking does not check certificate revocation.
- The print app has no automatic updates.

## Online orders 1.3.0 deployment

The relay is a separate Railway service named `toolshoppy-print-relay` on the `relay` branch. Its persistent volume is mounted at `/data`. It uses one replica, Dockerfile builds, `/health` HTTP checks, no sleeping and failure restart. No volume backups should retain uploaded documents. The current public endpoint is `https://toolshoppy-print-relay-production.up.railway.app`.

Environment variable names: `PORT`, `DATA_DIR`, `STORAGE_CAP_BYTES`, `NODE_ENV`, `PUBLIC_ORIGIN`, `RAILWAY_INGRESS`. The app supports `RELAY_URL` for development; the installer bundles the Railway HTTPS endpoint. Set the storage cap below the volume capacity to leave room for metadata and temporary writes.

To recreate the service: create an empty service in the ToolShoppy Railway project, attach a volume at `/data`, set the variables, select the relay branch or upload that checkout, and configure the Dockerfile, one replica, no sleeping and `/health`. Generate a Railway HTTPS domain and use that exact origin for `PUBLIC_ORIGIN`.

For the planned `print.toolshoppy.com`, add that custom domain to this relay service, then create a DNS-only CNAME named `print` pointing to the exact target Railway returns. Wait for TLS issuance and verify HTTPS before changing app links. DNS has not been changed as part of this Railway/GitHub-only release. Keep old links working and allow both origins in the response CSP during any migration.

Release order: relay first, installer second, website third. Verify a synthetic order after each release. The shop must enable online orders explicitly and print the separate online poster. Pause and link rotation are in Settings. UPI confirmation is always manual.

Rollback: pause online acceptance; roll back Railway to the prior compatible relay deployment without removing the volume; restore the previous installer ZIP and website version/checksum. Do not downgrade a PC with pending online files to 1.2.0 until the six-hour deadline passes and 1.3.0 cleanup runs. Version 1.2.0 does not enforce online expiry.

Remaining real-world acceptance: actual Windows printers and duplex/trays, real phones on mobile data, GPay/PhonePe/Paytm transactions, clean-PC installation and unsigned-installer warnings. Have privacy/terms reviewed for the jurisdictions where shops operate.
