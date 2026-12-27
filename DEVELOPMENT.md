# NK Store V2 — Phase 2 release candidate

This is an independent PostgreSQL-backed development deployment. Never deploy it over the original NK Store. Use the existing V2 Render Web Service and database, no new database or environment variables are required for test mode. Existing Phase 1 payment method rows are retained. Phase 2 initializes new nk2_* tables and seeds products, coupons and policies once, without resetting payment methods. The environment-created Super Admin remains valid. Additional staff now live in PostgreSQL; staff previously created in the ephemeral Phase 1 local file must be recreated if not migrated.

## Implemented
- Email/password player registration/login, hashed passwords, HttpOnly same-site sessions, profile settings and password change. Email addresses are **not verified**; email recovery, Google/Discord sign-in and MFA are not implemented. No original Firebase connection.
- Authoritative server product prices, INR/PKR store conversion, coupon date/eligibility/usage restrictions, server-generated order code, idempotent create, immutable payment-method snapshot, private image proof, region-specific transaction reference uniqueness, manual payment review, receipts, manual fulfillment queue and celebration.
- Admin dashboard, products, offers/coupons, regional payment manager (Phase 1), orders, manual delivery, support conversations and private staff notes, policies, staff access, recent customers, exchange-rate settings and audit history. Admin and regional access are enforced on the server.
- Proofs and public product images are distinct stores; private images require authenticated owner or permitted regional staff. Image uploads are restricted to PNG/JPEG/WebP up to 256 KB.
- Dashboard totals are for the most recent 250 region-scoped orders; test orders are excluded from verified sales.

## Deployment
Use main or the reviewed Phase 2 commit in the **V2** service. Node 24, build `npm ci --include=dev && npm run build`, start `npm start`. Keep the six existing Render variables. Do not upload any secrets to GitHub. Set `NK_LIVE_PAYMENTS=false` (default if omitted). PostgreSQL migrations are lazy; the first catalog load creates and seeds tables. A missing/unavailable DB fails closed; it never reads the old Firebase project. Keep both the web service and DB in the same Render region. Check provider backup and retention before production.

## Test checklist (do not send money)
1. Visit storefront, verify catalog and INR/PKR rates. Admin: update rate, product and coupon; reload storefront to verify.
2. Register two fresh test accounts; sign out/in, change password and reload.
3. Admin: verify at least one enabled payment method per region. Test mode displays method names but hides real payment coordinates and QR from players; actual values remain editable in admin.
4. Make one test order per region. Use dummy reference and small dummy screenshot. Verify unauthorized users cannot view another customer's orders or proofs.
5. Admin: inspect amount and private proof; approve, queue, record test delivery; check order receipt and celebration. No Minecraft commands are executed.
6. Create regional owners; check that India owner cannot view/edit Pakistan orders or methods and vice versa; ensure staff persists after restart.
7. Verify support threads and private notes, coupons, product changes, policy edits, exchange rate and audit history.
8. Before allowing live funds, verify the real bank account independently, arrange database backups, review store rules/commerce policies and privacy, arrange email verification/recovery, add stronger admin authentication, verify all end-to-end tests and define fulfillment procedure. **Do not set NK_LIVE_PAYMENTS=true merely because build passes.**

## Real Minecraft delivery
Manual only. The site will not dispatch RCON or arbitrary commands. A separate reviewed Minecraft plugin/bridge, actual server command mappings, verified Java/Bedrock player identity, and idempotent fulfillment acknowledgments are required before automatic delivery can be enabled. Store accounts do not display live game balances. Refund status is only a record; actual refunds must be processed externally.

## Verification
`npm run lint`, `npm test`, `npm run build`. Unit tests cover payment validation, regional roles, coupon totals and status transitions. Database-backed HTTP/browser tests require a dedicated test PostgreSQL instance and should be performed before accepting live money.
