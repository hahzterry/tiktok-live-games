# Real-connector hook

Games in this repo never talk to TikTok directly. They only talk to the shared
engine's event bus (`TikLive.on(...)` / `TikLive.emit(...)`). A real TikTok LIVE
connector is a separate, small adapter that translates live-room events into
engine events and calls `TikLive.emit(event)`. It plugs in at exactly one place.

## Event shape v2 (the only contract)

Every event passed to `TikLive.emit` looks like this (v2 fields are
optional for the adapter — the engine defaults them, so v1 adapters keep
working unchanged):

```js
{
  type: 'comment' | 'like' | 'gift' | 'share' | 'follow' | 'join',
  viewer: { name: 'Ava', photoUrl: 'https://...' },  // photoUrl may be ''
  text: 'A',        // comment text (comments only)
  coins: 199,       // gift coin value (gifts only) — engine maps to a tier
  count: 50,        // like count in this burst (likes only)
  at: 1770000000000, // ms timestamp; defaults to Date.now()
  giftName: 'Rose', // v2: named gift (gifts only), default ''
  giftId: '5655',   // v2: platform gift id (gifts only), default ''
  platform: 'tiktok' // v2: 'tiktok' | 'youtube' | 'twitch' | ..., default 'tiktok'
}
```

The engine fills in, before handlers run: `viewer.platform` (mirrors
`platform`), and for gifts `tier`, `baseCoins` (coins as sent) and
`multiplier`. Gift tiers (engine default, host-editable live via
`TikLive.config` / `TikLive.setTierThresholds`): small 1–99 coins,
medium 100–499, large 500+. A host gift→tier remap
(`config.giftTierRemap`, keyed by giftName or giftId) overrides the coin
tier, so "Rose does X, Lion does Y" is a host setting, not game code.
The host multiplier (default 1 = coins untouched) only scales gift
`coins` when the host sets it ≠ 1; `baseCoins` always keeps the original.

`emit()` also gates before handlers: profanity is masked (or the comment
dropped, host-configurable), host blocked words drop, a duplicate comment
(same viewer + same text within 1.2s — first copy always passes, so short
commands like `A`/`B`/keywords and single flag emoji work) is suppressed,
emoji-only spam (no alphanumerics and long/repeated) is dropped, and an
optional per-gift cooldown (off by default) can throttle gift floods,
and an optional per-viewer like cooldown (`config.cooldowns.likeMs`,
default `0` = off; host panel ❤️ Like field) drops repeat like events
from the same viewer inside the window, count included
(`TikLive.gateStats().likeCooldown` counts suppressions). Host triggers
bypass both cooldowns.
Adapters should still de-duplicate at the source; the gate is a safety
net, not a substitute. Platform badges render from `platform` in
`TikLive.avatarHTML` / `TikLive.drawAvatar` (non-TikTok by default).

## How to plug a connector in

1. Pick a maintained TikTok LIVE connector library for your language
   (for example a Node `tiktok-live-connector` package, or the equivalent
   Python library feeding a local WebSocket). The connector must handle
   reconnects and de-duplicate events — the engine keeps a 500-event log
   but does not de-duplicate for you.
2. Write a tiny adapter (example: `connector/adapter.js`) that subscribes to
   the live room and, for each live event, calls `TikLive.emit(...)` with
   the shape above. Load it in the game's `index.html` **after**
   `engine/tiklive.js` and **before** `game.js`, or run it as a separate
   page that posts events to the game page. Either way, games never import
   the adapter and never know it exists.
3. In OBS, use the game page as a browser source as usual. The adapter
   runs on the same PC, in the same browser context or a sidecar process.
4. To go back to simulated events, just don't load the adapter — the
   simulator (`window.__tiklive.inject`, `?sim=1` dev panel) works the
   same way the adapter does, through the same `emit` call.

## What the adapter must NOT do

- Never call game code directly, never touch `window.__tiklive.state`,
  never write to `localStorage` keys owned by a game.
- Never forward raw TikTok payloads; translate them to the event shape
  above first (this keeps games backend-free and testable offline).
- Never send credentials, session cookies, or tokens anywhere. The
  connector's login lives in the connector's own config, never in a game.

## Offline mode (default)

With no adapter loaded, every game runs on simulated events only
(`?sim=1` dev panel, `window.__tiklive.inject`, scripted sequences in
`tests/sequences/`). All tests run in this mode.

## Host config knobs games may read

`TikLive.config` persists host overrides to localStorage and applies
them live; every change fires a `tiklive:config` document event
(`detail: {key, config}`) and `config.onChange(fn)` callbacks. One knob
needs game cooperation:

- **Round length** — `config.roundSeconds` (host panel ⏱ Round secs,
  `0` = game default, the default). A game opts in by reading
  `TikLive.roundSeconds(SETTINGS.roundSeconds)` at round start (returns
  the host override when set, else the game's own default), and may
  listen for `tiklive:config` to apply a change mid-round. Until a game
  reads it, setting the knob changes nothing in that game — mechanics
  are unchanged by default, by design.
