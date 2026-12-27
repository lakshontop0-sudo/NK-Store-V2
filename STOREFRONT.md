# NK SMP Store V4
This package pairs the updated storefront with the original Phase 2 application, PostgreSQL server and admin console. Follow DEVELOPMENT.md for setup and testing. Use Node 24, npm ci --include=dev, npm run build and npm start. Keep payments in test mode while verifying the integration.

## Storefront
- src/components/Skyline.tsx contains the animated header, logo and Discord invite. The IP button copies the host. The Bedrock port is shown separately.
- src/components/Pixel.tsx defines the original badges. The six old JPGs are removed. Products referencing legacy /src/assets/images/ paths fall back to pixel badges without fetching those images. Admin-selected new art can override badges.
- src/storefront.css contains responsive layouts and reduced-motion styles.
- src/data/catalog.ts contains server information and initial products. Existing databases retain their own data. Configure the featured packages in the admin console.
- The private static preview disables account and payment APIs. This developer build retains the Phase 2 backend. No payment, database or automatic delivery setup is included.

## V5 — kit preview update
Original uploaded inventory screenshots are stored in `public/kit-previews/`. Cards and product details for named kit/rank tiers have a real screenshot preview with a keyboard-accessible modal, left/right navigation, and touch-friendly thumbnail gallery. Exotic and Exotic+ are also visible under More kit previews. Exotic and Exotic+ previews are shown without inventing separate kit prices or saleable products. No new prices, inventory enchantments, payment or delivery rules were invented. CSS micro-interactions honor reduced motion.
