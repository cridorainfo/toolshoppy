# ToolShoppy online print relay

Separate relay branch and Railway service. The static website must never serve this source or storage.

Customer phone -> HTTPS relay -> outgoing HTTPS poll from the shop PC. No inbound shop ports or dashboard forwarding. Shop registration is automatic. Shop and order bearer secrets are hashed on the relay. The shop PC alone converts documents, counts pages, creates quotes and prints after staff approval. UPI is paid to the shop and is not automatically verified.

## Run and test

Node 22 or later. No runtime npm dependencies.

```
npm test
DATA_DIR=/temporary/path node server.js
```

The integration suite needs the Windows app checkout beside this directory, or `PRINT_APP_DIR` set to its location. All tests use synthetic files and temporary data. Never point a test at real shop storage.

## Production settings

Railway service `toolshoppy-print-relay`, one replica, one attached persistent volume at `/data`. Disable sleeping, use the Dockerfile, set HTTP healthcheck `/health`, restart on failure. Do not enable volume backups for transient uploaded files. A backup would retain expired customer files.

Environment variable names: `PORT`, `DATA_DIR`, `STORAGE_CAP_BYTES`, `NODE_ENV`, `PUBLIC_ORIGIN`, `RAILWAY_INGRESS`.

The deployment uses the Railway HTTPS hostname. A future `print.toolshoppy.com` domain requires its DNS change and a new `PUBLIC_ORIGIN`; existing app versions continue using the Railway address. Support both origins in CSP before changing the canonical deployment origin while old links remain active.

`RAILWAY_INGRESS=1` is only for Railway public HTTP ingress. Railway documents its overwritten `X-Real-IP`. CF-Connecting-IP is accepted only when that verified peer is in Cloudflare's published IP ranges. Other forwarded headers are ignored. Never expose this service with a public TCP proxy or enable Railway ingress mode on a directly exposed local server. Recheck the bundled Cloudflare ranges when deploying behind Cloudflare.

## Retention and recovery

Six hours from the first upload, never from collection or completion. Timer cleanup runs every second; request guards reject expired access. Startup removes expired records, partial uploads and orphan bytes before listening. The shop carries the same deadline, removes originals/conversions/partials, and checks again before queued printing. A powered-off computer cannot physically delete files until it next starts. Copies saved elsewhere and printed paper are outside the app's control.

The JSON state is atomically replaced. Run a single replica only. Upload slots and capacity are reserved before streaming. At most 25 MiB each and ten files per order; raw uploads are PDF/JPEG/PNG/WebP by magic bytes, followed by full decoding on the PC. Storage capacity is configurable; interrupted uploads release their reservation.

Order/file operation IDs and revisions make retries safe. Print state is saved before sending to Windows; restart marks uncertain work failed for staff review. Physical printer completion cannot be proven, and a crash during spooling cannot provide exactly-once paper output. A deliberate reprint is a new, authenticated operation.

No analytics, ads, external fonts or third-party page requests. The HTTP CSP restricts scripts to the asset prefix and requests to the API prefix, including when a CDN inserts tags before the HTML. No uploaded names, contents or bearer secrets are logged by the application.

## Release and rollback

1. Test relay and app together, deploy relay and verify health and a synthetic order.
2. Package and install app 1.3.0 into a temporary directory. Publish the ZIP to the downloads branch with version, size and SHA-256.
3. Deploy website generated setup instructions, privacy disclosures and matching installer checksum.

Rollback: pause online acceptance, roll the relay back to a compatible deployment while retaining its volume and cleanup; replace the download with the previous installer and revert website release copy. Do not downgrade a shop PC with online files to 1.2.0 until its online deadline has passed and 1.3.0 cleanup has run. Version 1.2.0 does not understand online retention.

Official references checked during implementation: https://docs.railway.com/networking/public-networking/specs-and-limits, https://docs.railway.com/volumes/reference, https://expressjs.com/en/guide/behind-proxies/, https://www.cloudflare.com/ips-v4, https://www.cloudflare.com/ips-v6.
