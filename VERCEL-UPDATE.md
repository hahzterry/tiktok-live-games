# LiveMini.games — Creator Pro + Card League build repair

The original Card League archive came from the static site snapshot, while the deployed repository's package.json ran the commercial build. This combined version restores the missing build script, commerce dashboard, billing API and local dev script, keeps Card League and its NFC registry, merges both homepage and studio navigation updates, and pins Node.js to 22.x.

## Update your existing repo
Back up your current local repo and any local changes. Extract this archive, then copy the CONTENTS of tiktok-live-games-main into the existing repository root; do not copy an extra nested root and do not replace the .git directory. Do not copy or overwrite .env secrets. Review git status and git diff before committing. The package contains default configuration only.

From the repo root with Node 22:
```sh
npm install
npm test
npm run build
git status --short
git add -A
git diff --cached --stat
git commit -m "Merge Card League and fix commercial Vercel build"
git push origin main
```
Review staged changes carefully before committing; never commit real environment values, secret keys, generated dist/ files, or local unrelated changes.

## Vercel
Framework preset: Other. Root directory: repository root. Install: npm install. Build: npm run build. Output: dist. Node: 22.x.
Confirm the deployment is attached to the new commit, not 2456930. Redeploying 2456930 without cache will not include the new script.

## Separate Stripe webhooks
Keep STRIPE_WEBHOOK_SECRET for /api/platform?action=webhook. Add CARD_STRIPE_WEBHOOK_SECRET for /api/cards?action=webhook. Each must be the signing secret of its own endpoint. Do not overwrite one with the other. Use test credentials first; keep CARD_COMMERCE_ENABLED=false until end-to-end commissioning. See COMMERCIAL-SETUP.md and docs/CARD-COMMERCE.md for full environment, SQL, setup and testing instructions.

## Local validation
Six automated test cases passed with mocked card commerce and local Creator Pro routes. Build and output checks passed on Node 24.24.0 in the available environment; Vercel config targets Node 22.x. This is not a live Vercel deployment or a test of real payments, Supabase access, or NFC hardware.
