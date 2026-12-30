# NK SMP Season 5 — integrated V2 storefront
The production build uses the existing Phase 2 PostgreSQL application. Do not set VITE_STATIC_PREVIEW in the Render web service. Build with Node 24: npm ci --include=dev && npm run build. Start with npm start. Keep the existing database, admin configuration and payment mode unchanged. See DEVELOPMENT.md.

The Season 5 home, store, Heart Powers, NKWeapons, Patrons and Punishments use the supplied design and original animated assets. The original ranks, kits, keys, shards, coins, money, offers, player accounts, search, carts, orders, support, policies and /admin remain available. No database changes are needed. The original server port 19149 is retained pending confirmation of the Season 5 port.

Power and weapon prices are pre-launch reference prices only, not orderable products. Patrons and Punishments use public/community.json (empty by default); publish only approved public records. They do not sync from Minecraft or purchase records. Minecraft automatic fulfillment remains a separate integration.

For a standalone visual preview, explicitly set VITE_STATIC_PREVIEW=true for a Vite-only frontend build. Do not deploy that build as the full store: it disables sign-in, checkout and admin. The default full build retains all original server-side routes.

WeaponLoop plays 24 rendered poses per model from public/turn. The two featured model sheets have 512 px frames, other 12 sheets use 288 px frames. Keep original transparent WebP sheets. Animation toggle respects reduced motion; PNG images are loading fallbacks.

## Integration verification — 30 December 2026
Compared the merged source against NK-Store-V2 main (commit b0d1547a22617d5ef9fb9407f476d5478f04341d). All server source, database migration code, security rules, seed catalog, admin console, admin tabs, admin access and payment manager are unchanged. Existing product and payment data are not reset. TypeScript, 15 existing unit tests, and the full production build passed using the workspace's Node 24 dependencies. Local server health returned 200, admin status returned 200, unauthenticated admin orders returned 401, and a missing database returned 503 (no live database used). Browser automation could not run because the workspace Chromium executable was unavailable. Test the real V2 staging deployment with a dedicated database before merging to the production branch; live orders and visual behavior are not yet verified.

Deploy only to the existing independent V2 service, not the original NK Store. Do not change any existing Render secrets or database connection. Review the IP/Bedrock port and public records before release. No live publication was performed.
