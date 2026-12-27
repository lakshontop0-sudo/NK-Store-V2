# NK Store production development — milestone 1

This branch is a **development-only** update; do not deploy it over the live prototype. Keep the existing design/catalog. Real checkout is intentionally disabled until authoritative order pricing, secure player authentication, and fulfillment are ready.

## Run locally (no hosting required)

Requirements: Node.js 22.12+ or 24, npm, and PostgreSQL (local installation or managed test instance). Create a dedicated database and least-privileged user with schema creation rights for the two initial tables. Do not use a production database. Example local connection in `.env`: `DATABASE_URL=postgresql://YOUR_TEST_USER:YOUR_TEST_PASSWORD@localhost:5432/nk_store_dev`.

If you already have Docker installed, the optional `compose.dev.yml` runs PostgreSQL locally: set POSTGRES_DEV_PASSWORD in .env and run `docker compose -f compose.dev.yml up -d`. Set DATABASE_URL using the nk_store_dev user and database, with the password URL-encoded if it contains special characters.

1. `npm install`
2. Copy `.env.example` to `.env`. Set DATABASE_URL, ADMIN_PANEL_USERNAME, ADMIN_PANEL_PASSWORD (at least 12 characters), and ADMIN_SESSION_SECRET (random secret, never commit).
3. `npm run dev`; open localhost:3000. The admin login lives at /admin and is absent from public navigation.
4. Sign in with the configured admin, open Payments, choose India or Pakistan, and create a **test** method. Enable it to make it visible on the checkout preview. Never enter real account details or real QR codes into publicly hosted development preview.
5. `npm test`, `npm run lint`, `npm run build`.

The payment manager uses PostgreSQL and automatically creates `nk_payment_methods` and `nk_payment_audit` on first use. QR images are restricted to PNG/JPEG/WebP data images, maximum 256 KB. Each change is written in a database transaction with an audit event. Disabled methods are omitted from public checkout; server-side role checks restrict regional admins. A direct URL is not an authentication mechanism.

## Safety gate

- No real-money checkout or client-created orders. Deploying the updated Firestore rules separately is necessary to deny new direct Firestore order writes; no existing Firebase rules have been deployed by this branch.
- External delivery dispatch and legacy proof upload/download endpoints disabled. The old prototype shared its proof-upload endpoint for product images, so that upload is also disabled pending replacement private/public asset upload routes.
- First-visit public admin registration disabled; initial owner is provisioned by environment.
- Phase 1 uses the bundled catalog and guest cart. The browser no longer initializes the prototype's Firebase configuration, and player sign-in and legacy Firestore admin tabs are disabled. The regional payment manager uses the separate PostgreSQL test database. No separate Firebase project is required to demonstrate Phase 1.
- Staff credentials remain in the existing local staff file; this is not the final production identity architecture. Current payment audit is stored but not yet displayed in the legacy Audit Logs view.

## Remaining milestones

1. Authoritative products and regional prices (explicit PKR prices), coupons, order records and unique payment references in PostgreSQL.
2. Google/Discord authentication, secure owner bootstrap, MFA, unified RBAC and persistent sessions.
3. Validated order with immutable payment method snapshot; private proof storage and regional approval; receipt, admin logs/analytics.
4. Idempotent Minecraft bridge, trusted allowlisted product fulfillment, verified Java/Bedrock account linking, Discord notifications.
5. Rank upgrades/gifting, support integration, backup/restore, visual and security tests, deployment and commercial usage review.

No hosting or real payment is required for this milestone.
