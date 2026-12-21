# LiveMini Card League + physical collectibles
The other supplied Card Factory archive contains documentation and preview art only. Card League is a new first-party game, with original crew-voting rules and independently drawn visuals. No Livecade source, images, names or overlay account are required or shipped.

## Feature map
- Game #123, registered in the same gallery, panel and local LIVE Studio title list as the existing 122 games.
- Free commands BOLT, ORBIT, WAVE; equal one-display-identity vote per round. The stage shows a preview of the last participant's crew card. Existing local connectors and simulator inject comments in the engine's event format. No authenticated personal identity or server-issued game score is claimed. The game never transfers viewer names, avatars, scores, comments or gifts into checkout.
- /collectibles/ is a separate, consent-based custom-order page. It does not require game participation. Customers enter their own display name and choose a crew and finish; one 2.5 x 3.5 in physical card per checkout. Standard $14.99; textured $24.99; standard US shipping included. These are editable starter prices, not a validated business margin.
- Stripe Checkout handles payments, shipping address and contact details. Server defines prices, validates input, verifies payment via Stripe API and signed webhooks. Supabase stores the restricted order registry, not addresses or full checkout details.
- /collectibles/status.html is a private, unguessable bearer-link lookup (no user account yet). Customer can copy the link after successful checkout; admin may reconcile a payment if they close Checkout. Never expose the lookup link.
- /collectibles/admin.html is a server-key-gated operator page, not a public dashboard. Paid orders can generate a serial and programming link, download front and back SVG, activate the programmed tag, mark shipped or revoke it.
- /collectibles/verify.html is a privacy-preserving tag registry check using an opaque token, stored hashed in Supabase. Active entries show serial, crew, finish, test flag and activation date; no name, address, payment or personal details. The private key and sensitive server operations never belong in browser JS.
- No NFT, custody, resale or transfer pipeline yet. No game money, speculative price or verified achievement. Should you later launch TradeNCard separately, move the commerce server/registry and identity integration with explicit migration and update the shop URL. Existing LiveMini games remain on LiveMini.

## Vercel setup (test first)
1. Back up your existing project and use a feature branch. Copy the upgraded files or replace the checkout with this complete folder, preserving your existing Git remote. Don't copy a second root folder inside your original repository.
2. Open existing Supabase project SQL Editor. Run `supabase/card-commerce.sql`. Verify table `lm_card_orders` has RLS enabled and no anon/authenticated grants.
3. In Vercel, Framework Preset: Other; Build Command: `npm run build`; Install Command: `npm install`; Output Directory: `dist` (root vercel.json); choose Node.js 22.x. The dependency-free REST API is `api/cards.mjs`; Vercel Node Web Standard fetch runtime. Plain static hosting (including GitHub Pages) can preview the game but cannot process orders. Use Vercel dev or a deployment to test server functions. Existing local LIVE Studio remains separate.
4. Set the following Vercel environment variables. Set CARD_PUBLIC_URL to the exact HTTPS origin you're testing (no trailing subpath). Add server-only credentials, never NEXT_PUBLIC_ or VITE_ variants.
   - CARD_COMMERCE_ENABLED=false until commissioning, then true in test environment. Turning it off blocks new checkouts while configured registry, webhook and status routes stay available.
   - CARD_PUBLIC_URL=https://livemini.games (or your exact preview deployment URL)
   - SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   - SUPABASE_SERVICE_ROLE_KEY=the existing legacy service_role key (server only). This implementation uses Bearer JWT and apikey headers, not the newer sb_secret_ format.
   - STRIPE_SECRET_KEY=sk_test_... (or a restricted test key with needed permissions)
   - CARD_STRIPE_WEBHOOK_SECRET=whsec_... (from the webhook endpoint, not the Stripe API key)
   - CARD_ADMIN_KEY=random secret at least 32 characters (e.g. `openssl rand -hex 32`). Keep it out of commit history and password managers shared with customers.
   - CARD_AUTOMATIC_TAX=false; set true only after configuring Stripe Tax. Determine the applicable sales-tax registration/collection, shipping, return, refund, privacy and product terms for your business before accepting live orders. Add those policies and customer support to the checkout page before opening to the public.
5. Configure Stripe test webhook at `https://YOUR_DEPLOYMENT/api/cards?action=webhook`, events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `charge.dispute.created`. Copy this endpoint’s signing secret to CARD_STRIPE_WEBHOOK_SECRET in Vercel and redeploy. Leave the Creator Pro endpoint signing secret in STRIPE_WEBHOOK_SECRET. The handler verifies signature + timestamp before processing and queries Stripe for canonical state; use a test-mode API key and webhook. Card payment method only. Live mode requires separate keys/webhook and production configuration.
6. Browse /collectibles/ in the same origin, place a test order using Stripe's published test card numbers, return to status page. Open /collectibles/admin.html, enter CARD_ADMIN_KEY, Load orders. Check order shows paid + TEST. Validate failed payment, canceled checkout, retry and refund cases. Test orders should never be commercially shipped; verify labels on preview/admin/registry.
7. Configure Vercel/edge rate limiting for /api/cards (checkout/status/verify especially) and secure operator access (IP allowlist or SSO if available). Monitor spam, failed signatures, checkout abandonment and admin access; review data retention and restrict access to Stripe/Supabase. Do not rely on a shared admin key alone for a large team. The pilot returns the latest 100 orders; scale with pagination/user accounts before volume rises.
8. After real test-mode commissioning and fixture/card durability checks, create live Stripe webhook + set live key and secret, then redeploy. Confirm pricing, tax, shipping, refund rules and contact details. No live account keys are included in the ZIP.

## NFC production steps
Recommended starter tags: NFC-enabled PVC or non-metal card/inlay compatible with NDEF URI writing (test your actual material and adhesive). DO NOT assume the UV printer writes RFID/NFC. A phone NFC writer application or dedicated NFC programmer writes the tag separately from the UV printer.

1. In the operator page select a paid order; prepare card. Download both SVGs and copy programming link from the panel. The token is randomly generated, stored only as hash and returned at preparation; admin can explicitly rotate to invalidate a lost link. Do not send the private admin screen or token list to customers.
2. SVG is trim-size art (2.5 x 3.5 inches, 750 x 1050 viewBox), two sides, with text and crew mark, not a ready-calibrated print job. Convert text to paths if necessary in your graphics software; set appropriate printer color profile and white/varnish layers, stock primer/adhesion and bleed in xTool Creative Space. Use a jig and confirm alignment on test blanks before production. Do not use metal cards with ordinary tags without a tested on-metal design.
3. Print, then write the exact /collectibles/verify.html#TOKEN URI into the tag as an NDEF URL record. Check phone opens correct URL. The verify page should report inactive until you activate. Lock write access on suitable tags only after testing (permanent locking is irreversible). Mark checked and activate in operator page; retap and compare displayed serial to card. Mark shipped only after shipping; look up the shipping address separately in Stripe.
4. Static NDEF URLs are copyable: this is an active registry lookup, **not cryptographic chip authentication**, proof of possession, anti-counterfeiting or legal ownership. A malicious person could clone a registered URL and printed serial. For high-value editions, use NTAG 424 DNA / TagTamper or comparable secure dynamic authentication with per-tag keys securely provisioned, server-side AES/CMAC verification and replay detection. This release does not implement that system or NFC writing automation. Test actual iOS/Android devices.
5. Refund or dispute events disable tag verification; admin can revoke manually. Rotate a link only when reprogramming/replacing card (old link stops working). If a charge is refunded before checkout event, backend looks up the payment intent's order reference.

## LIVE setup
Existing LiveMini local studio (see local/studio/README.md): install Node 22, run its local server, choose Card League and use same existing OBS browser output http://127.0.0.1:8768/play. On Vercel use /games/123-card-league/ for practice, or gallery ?play=123 and panel.html#123-card-league. The supplied Livecade hosted game is independent. No Livecade account is needed for this original game. Use the connector only with authorization from the applicable platform. Verify the platform's current terms before broadcast. Gifts may trigger shared engine presentation but cannot change the new game's votes, card appearance or commercial entitlement. Never offer physical goods, NFTs, exchangeable assets or paid random rarity for TikTok gifts. The card shop is an independent fixed-price transaction, not a LIVE gift redemption or paid game.

## Tests
Node 22+:
```sh
node tools/build-catalogue.mjs --check --check-covers
node tests/card-league-logic.mjs
node tests/card-commerce.mjs
```
Mock-based API tests verify server-owned amount, private links, signed webhook, unpaid-order rejection, admin authorization, activation, rotation and refund revocation. They do not contact Stripe or Supabase. Game logic test uses a small DOM/event mock. For full browser testing on a machine with Playwright installed:
```sh
python3 -m http.server 8901
# separate terminal
node tests/card-league.mjs
```
Run the existing gallery/panel and full game harness with Playwright as described in the existing README. Chromium was unavailable in the package preparation environment. Browser layout, the Vercel deployment, live TikTok connector, real Stripe and Supabase operations, PVC stock and NFC hardware must be validated before production.

## Decisions for this pilot
Custom merch uses self-entered display name, not a verified viewer identity. No persistent collectible achievements in the game (event identity is not a signed server-side account); a separate consent-based card design purchase is deliberately safer than treating simulator events or TikTok gifts as payment. Fixed standard/textured prices are optional starter assumptions; no NFT and no automatic xTool printing bridge. Edit both server price constants and public UI shown prices when changing prices. Confirm actual card size, ink and tag material compatibility, fulfillment costs and policies before accepting live payment.
