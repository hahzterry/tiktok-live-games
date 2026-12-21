# TikTok LIVE Games

[![Open the interactive game library](gallery/preview.webp)](https://instafire.github.io/tiktok-live-games/)

**[Browse 123 games](https://instafire.github.io/tiktok-live-games/)** · [Control panel](https://instafire.github.io/tiktok-live-games/panel.html) · [Download the project](https://github.com/instafire/tiktok-live-games/archive/refs/heads/main.zip)

Play a portrait game in your browser. Send a test comment, drop 100 likes, or try a gift to see what the audience can do. Save favorites with the heart on a game card. The gallery and control panel share favorites in the same browser.

### Try a game

| Demo | Your first move |
| --- | --- |
| [Midnight Manor](games/046-midnight-manor/README.md) | Hide in door `1`, `2` or `3`. Tap for a clue and type `SAVE` to rescue a ghost. Local Studio includes an optional AI host. |
| [Pebbleton](https://instafire.github.io/tiktok-live-games/?play=121) | Propose a law to Officer Stamps. Vote `DUCK` or `CAT` to elect a mascot. |
| [Reef Rush](https://instafire.github.io/tiktok-live-games/?play=111) | Type `FISH` to join, send 100 likes to feed the tank, then try `COLOR rainbow`. |
| [Mya’s Ice Cream Cart](https://instafire.github.io/tiktok-live-games/?play=119) | Order `mango` and share to start a combo. |

## Local LIVE editions

**[LIVE Studio](local/studio/README.md)** connects all 123 games to a running public TikTok LIVE. GitHub Pages simulates events.

1. Install [Node.js](https://nodejs.org/) 22.13 or newer. Clone or extract the **entire repository** so each launcher can find the shared engine.
2. On Windows, run `Start LIVE Studio.cmd` from the repository root. On other platforms, open a terminal in `local/studio` and run `npm ci --ignore-scripts` followed by `node serve.mjs`. Keep that process running.
3. Open the dashboard. Practice first, then capture the game at **1080 × 1920** in OBS or TikTok LIVE Studio. Capture audio from one game window if you use voice.
4. Start a public TikTok LIVE. Enter its `@username` in the local dashboard and click **Connect**. The connector listens to your broadcast. Start and end the broadcast in your streaming app.

Use [one control panel](http://127.0.0.1:8768/) and [one OBS source](http://127.0.0.1:8768/play) as you switch games. Let chat decide what plays next with a 30-second vote. A channel change starts a fresh session.

### Optional dedicated studios

These launchers retain the individual dashboards and their game-specific tools, including the optional AI voice hosts for Reef Rush and Pebbleton.

| Setup and commands | Windows launcher | Open once running |
| --- | --- | --- |
| [Pebbleton](local/pebbleton/README.md) | `local/pebbleton/Start Pebbleton.cmd` | [Studio](http://127.0.0.1:8767/) · [Game](http://127.0.0.1:8767/play) |
| [Reef Rush](games/111-aquarium/README.md) | `local/reef/Start Reef Rush.cmd` | [Studio](http://127.0.0.1:8766/) · [Game](http://127.0.0.1:8766/play) |
| [Mya’s Ice Cream Cart](games/119-myas-ice-cream-cart/README.md) | `local/cart/Start Game.cmd` | [Cart and controls](http://127.0.0.1:8765/) |

**Voice is optional.** See the [Pebbleton voice guide](local/pebbleton/README.md#voice-privacy-and-cost) and [Reef Rush voice guide](local/reef/Voice%20host.md) for provider settings, privacy and costs. Use the local Windows setup scripts or server environment variables. Keep credentials out of the checkout.

## Build and customize

The [connector guide](docs/CONNECTOR.md) describes how to send events to the other browser games. [Gallery artwork](docs/gallery-art.md) documents the covers and featured illustration.

## Layout

```
gallery/        library interface, local artwork and WebP previews
local/          optional loopback studios for Pebbleton, Reef Rush and the cart
engine/         shared engine (tiklive.js + tiklive.css) — event bus, gift tiers,
                viewer identity, stage scaling, HUD helpers, action queue,
                rate limiting, like batching, simulator, persistence, audio
                scenes.js + scenes.css render atmosphere and event effects
                scene-profiles.js configures each game's surface and colors
games/          one folder per game: 001-team-clash, 002-vault-vacuum, ...
                each with index.html, game.js, style.css, README.md
tests/          Playwright harness (harness.mjs), run-all.sh, sequences,
                screenshots/
docs/           CONNECTOR.md — how a real TikTok LIVE connector plugs in
PROGRESS.md     status table for all 123 games
```

## Control panel (all 123, one place)

Serve the root and open `panel.html`: browse/search/filter all 123 games,
run the selected game in the stage (1080×1920, scaled), switch with
prev/next or arrow keys, favorites + recent, global vs per-game settings
(gift tiers/remap, presets, roundSeconds, goal targets, multiplier,
cooldowns, TTS, safe-zone guide, sim mode), sim event buttons + flood,
live status/event log, and clean OBS URL open/copy per game. Design:
`PANEL_DESIGN.md`. The gallery and panel share `catalogue.js`, generated from `games/`,
`tools/game-titles.json` and `engine/features-ui.js` by
`node tools/build-catalogue.mjs` (`--check` fails on drift); panel test:
`node tests/panel.mjs`.

## Run a game

Serve the project root over HTTP (plain `file://` works for the page, but
HTTP is what OBS and the tests use):

```bash
cd tiktok-live-games
python3 -m http.server 8901
# open http://127.0.0.1:8901/games/001-team-clash/
```

Add `?sim=1` to the URL for the simulator dev panel: inject comments,
likes, gifts of each tier, follows, shares, joins, disconnect/reconnect,
and run the demo sequence by hand.

In OBS: add a Browser Source pointing at the game URL, 1080×1920.

## Test a game

With Playwright installed and a static server on port 8901, run
`node tests/gallery.mjs` for the library, favorites, live filters, cover
images and simulated events. The script also accepts the public gallery
URL as its first argument.

```bash
bash tests/run-all.sh            # every game
bash tests/run-all.sh 001-team-clash   # one game
node tests/harness.mjs 001-team-clash
```

The harness loads the page headless at 1080×1920, fails on ANY console
error or page error, injects the game's scripted event sequence
(`tests/sequences/<slug>.json`, or a generic sequence if absent), asserts
the game state actually changed (`window.__tiklive.state()` before vs
after), and saves a screenshot to `tests/screenshots/<slug>.png`.

## Build a new game

1. Read an existing game plus `docs/CONNECTOR.md` to learn the shared
   platform architecture.
2. Create `games/NNN-slug/` with `index.html`, `game.js`, `style.css`,
   `README.md`. Load `../../engine/tiklive.css` and
   `../../engine/tiklive.js` first, then your own files.
3. Register with `TikLive.registerGame('<slug>', { getState, settings, reset })`
   and build all logic on `TikLive.on(...)` handlers. Use the engine for
   everything common (tiers, avatars, HUD, queue, cooldowns, like batching,
   persistence, audio). Game code holds only that game's logic and art.
4. Use CSS, canvas or bundled artwork with permission. Keep assets local. For shared scene effects, add a profile with
   the game ID, scene selector, motif, two colors and the free event you
   want to acknowledge. Load the scene stylesheet and scripts in the same
   order as the existing games. Keep scoring feedback in the game code.
5. Write `tests/sequences/<slug>.json` covering the game's real mechanics
   (join keyword, a gift of each tier, likes, comment, share/follow).
6. Add the title to `tools/game-titles.json` and a landscape preview in
   `gallery/covers/NNN.webp` using the unpadded numeric ID. Run
   `node tools/build-catalogue.mjs` to refresh the gallery and panel.
7. Run the harness on your game until it PASSes, then update PROGRESS.md.

## Rules

- Complete runnable code. No stubs, no TODOs, no placeholders, no lorem text.
- Every game loads with zero console errors and passes the harness.
- Suggested defaults from prompts (where the source page didn't state a
  value) are implemented as editable settings at the top of `game.js`.

## Card League & physical collectibles

Game #123 is an original free crew-voting game. The independent physical-card shop, registry and admin workflow are documented in [CARD-COMMERCE.md](docs/CARD-COMMERCE.md). No Livecade assets or code are included. Production commerce is disabled until configured.

## Merged Creator Pro + Card League deployment

See [COMMERCIAL-SETUP.md](COMMERCIAL-SETUP.md) and [Card League commerce setup](docs/CARD-COMMERCE.md). Run `npm install`, `npm test` and `npm run build` from the repository root. Vercel serves the generated `dist/` folder and deploys both root `api/` handlers separately. Configure both Stripe endpoint signing secrets (STRIPE_WEBHOOK_SECRET and CARD_STRIPE_WEBHOOK_SECRET). The original local Studio and its setup are unchanged.
