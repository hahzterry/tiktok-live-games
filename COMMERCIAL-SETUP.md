# LiveMini.games commercial upgrade

## Product
Free: 123 practice games, 300 hosted connected minute buckets per UTC calendar month, basic gift analytics, audience rankings, existing LiveMini branding. Creator Pro: $4.99 USD/month, no monthly plan cap (subject to infrastructure capacity), per-game analytics, CSV and creator account. Enterprise: custom engagement, branded game work by agreement, multi-creator campaigns, authorized USD commerce input, sales rankings and report CSV; inquiry dialog opens an email draft to hahz5d@pm.me. No message is sent automatically.

## 1. Supabase
Create a project or use your existing project. Back up before changes. Run `supabase/001_commercial.sql` in SQL Editor (isolated lm_ tables; no destructive migration). Enable Email/Password sign-up, email confirmation and configure confirmation emails/SMTP. Set Auth Site URL to your deployed origin and allow `/commerce/account.html` on that origin for redirects. Do not share the service role key or relay token. New profiles are provisioned on first authenticated API request. Roles and verified handles require human approval; verify TikTok account ownership and LIVE eligibility separately. In SQL Editor, after the creator signs in, use their actual account ID:

```sql
-- Replace both values only after ownership verification.
update lm_creators set verified_handle='verified_tiktok_handle' where id='CREATOR_UUID';
-- For approved commercial accounts only:
update lm_creators set role='agency' where id='AGENCY_UUID';
update lm_creators set role='enterprise' where id='ENTERPRISE_UUID';
```

## 2. Stripe (test mode first)
Create a recurring product/price named Creator Pro, USD 4.99 each month. Copy its `price_...` ID. Enable Stripe Customer Portal (subscription management and invoices). Configure webhook endpoint `https://YOUR_DOMAIN/api/platform?action=webhook`, API version 2024-06-20, events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`. Use the endpoint-specific signing secret. Checkout is server-created, checks actual amount/currency/interval, and only webhook/current subscription state grants access. Trialing is supported if configured in Stripe; no trial is offered by default. Test a checkout, cancel, failed renewal and webhook replay before production. Taxes, provider fees, refund policy, privacy/terms, and geographic availability need operator review.

## 3. Vercel
Import the repo, Framework Preset Other, root directory project root, Build Command `npm run build`, Output Directory `dist`, Node 22. The root `vercel.json` applies the settings. Set production and preview environment as appropriate (use test Stripe/Supabase for preview). Set the following from `.env.example`:

- `SUPABASE_URL`, `SUPABASE_ANON_KEY` (public), `SUPABASE_SERVICE_ROLE_KEY` (secret)
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_CREATOR_PRO`
- `APP_URL`: exact canonical HTTPS origin, e.g. https://livemini.games
- `LIVEMINI_BRIDGE_TOKEN` and `GIFT_ID_SECRET`: two separate strong random secrets; generate separately with `openssl rand -hex 32`.
- `ENABLE_CONNECT_PAYMENTS=false`, `ENABLE_COMMERCE_INGEST=false` until approval.

Test on the actual deployment, including account email confirmation, checkout, portal, entitlement expiry, relay events, quota boundary, disconnects and enterprise access. Vercel build excludes backend source, SQL, private files and the local relay from the static public directory. API is deployed as a function. Local preview `npm run dev`; `npm test` and `npm run build` for smoke checks. No dependencies needed for Vercel server. For physical card purchases, also follow docs/CARD-COMMERCE.md. The card webhook uses CARD_STRIPE_WEBHOOK_SECRET, a separate endpoint signing secret.

## 4. Hosted LIVE relay
A trusted provider adapter must attest room connection and stable event identifiers. API uses bearer `LIVEMINI_BRIDGE_TOKEN` held only by operator, never creators. API routes `relay-queue`, `relay-lease`, `relay-event`, `relay-end`. The included optional `server/managed-relay.mjs` uses the original unofficial TikTok connector, NOT official TikTok API authorization. Do not use it until authorized and reviewed under TikTok rules; otherwise use an approved provider adapter. For an authorized deployment, run `npm ci --prefix local/studio`, set `APP_URL`, `LIVEMINI_BRIDGE_TOKEN`, `ENABLE_MANAGED_RELAY=true`, optional `EULER_API_KEY`, `LM_MAX_ROOMS`, and `node server/managed-relay.mjs` on an always-on worker (Railway or equivalent), not Vercel. Operate one worker initially. No browser-supplied events count for hosted rankings/usage. Missing stable upstream IDs are skipped, gift streak resolution uses the original normalizer. Operator-relay provenance is not TikTok certification. Free quota uses atomic minute buckets (partial connected minute counts once, resets UTC), short lease and stops hosted delivery at the limit. Original offline/local game paths are retained for practice and not remotely enforceable; this is not DRM. Game engine can receive local simulated events but they do not change server analytics. Use creator dashboard for hosted session; reconnect or end as needed. Add production rate limits, monitoring, retention and abuse controls before scale.

## 5. Independent payments and affiliates
Connect is optional and disabled by default. Enable Express accounts in Stripe and review support payment use with Stripe/TikTok rules. After approval set `ENABLE_CONNECT_PAYMENTS=true`. Creators onboard via account links, then may share their independent support checkout. The initial example is a voluntary $5 payment, with $0.50 application fee (10%) before payment/provider fees; it grants no in-game benefit or prize. The platform does not take a share of TikTok Coins, gifts or Diamonds, nor convert them into cash. Connect funds and bank payouts are handled by Stripe; ledger reflects verified support charges, not confirmed bank deposits. Refund/dispute entries require review and manual reconciliation including transfers/application fees. Affiliate 20% commission on eligible paid invoices is a suggested business setting, pending reconciliation, not automatic payouts; adjust after commercial review. Connect payments are separate from Pro subscription.

## 6. Enterprise
Approve enterprise role only after signed agreement; create campaign, add consented verified creator IDs, view sales results and export CSV. The ingest route `relay-shop` accepts authorized provider order data only after `ENABLE_COMMERCE_INGEST=true`, with `campaign_id`, `creator_id`, `order_id`, `net_cents` (nonnegative, corrected to zero on full refund), `currency` (`usd`). Stable provider order IDs deduplicate; send updated net amount for refunds. Direct TikTok Shop OAuth/partner API is not supplied; approved provider integration/permissions are required before enabling. Reports initially support up to 1,000 orders per campaign and 50 campaigns per account; paginate/aggregate before production scale. Branded games and sponsorship contract fulfillment are custom work, not automatic generation. Support is a mailto inquiry draft. 

## Release checklist
All dependencies and outside credentials must be configured by the operator. Run migrations against a non-production project; verify Stripe test events, Connect onboarding and payouts, trusted relay and Shop permissions end-to-end. Confirm hosting/worker capacity, retention/privacy, security, pricing/tax and provider terms prior to launch. This package is a software implementation with local automated checks; it does not attest live account activation, external service approval, or production readiness.
