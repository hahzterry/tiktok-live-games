# United control panel — design (pass 21, 2026-12-12; pass 20 base 2026-12-11)

One panel to browse, run, switch and manage all 121 games:
`panel.html` (+ `panel.css`, `panel.js`, generated `catalogue.js`).
`index.html` stays the public catalogue and links to the panel.

## Principles

1. **No drift.** `games/` directories are the single source of truth.
   `tools/build-catalogue.mjs` generates `catalogue.js` from them
   (number + slug from the folder, title from the `index.html` card,
   family parsed from `engine/features-ui.js` `P17_FAMILY` assignments,
   unassigned → `arcade`, 121 → `town`). `--check` fails if
   catalogue ≠ folders ≠ index cards. The panel never hand-lists games.
2. **Panel state survives switching.** Search, filter, sort, scroll,
   settings scope and event log live in the panel document; only the
   stage `<iframe>` navigates. Deep link `#<slug>`; last game, favorites,
   recent and settings persist in `localStorage` (`tiklive:panel:v1`).
3. **Settings have exactly three layers, labelled in the UI:**
   engine defaults → **Global** (panel) → **This game** (panel override).
   Effective = global merged with per-game. The panel applies the
   effective set to the running game on every load and every edit via
   the bridge, so switching games re-applies that game's effective set.
   Editing scope is a segmented control (Global / This game); fields
   inherited from global are badged; "Clear overrides" drops a game's
   layer. Caveat, documented in UI: the engine also persists applied
   config to `tiklive:config:v1`, so a standalone OBS source opened
   later inherits the last applied set until the panel applies another.
4. **Bridge, not DOM poking.** `engine/panel-bridge.js` is loaded by
   `tiklive.js` boot only when the game is framed or `?panel=1`.
   Same-origin `postMessage` protocol v1, command whitelist, request ids:
   `ping, status, inject, hostTrigger, configGet, configSet, preset
   {list,save,load,delete}, pause, resume, multiplier, tts, safe,
   reset, disconnect, reconnect`. Unsolicited: `ready` (gameId, version,
   settings), `gameEvent` (every emitted event, for the log tail),
   `config` (changes made inside the game, e.g. its own host panel).
   Backwards compatible: unframed games never load it; no mechanics,
   scoring or defaults change. Origin check: `event.origin` must equal
   `location.origin` (`file://` `'null'` accepted only on `file:`).
5. **Stage is the game, untouched.** Iframe internal viewport is
   exactly 1080×1920, CSS-transform scaled to fit — identical layout to
   OBS. OBS mode = clean game URL (new tab / copy link, optional
   `?sim=1`/`?host=1`/`?safe=1` suffixes), never the panel itself.
6. **Phone first.** At 390×844 the stage is in the first screen;
   Games / Manage / Status become tabs below it. Desktop is
   browser | stage | manage+status columns.

## Surface

- **Browser:** search (number/title/slug/family), family filter with
  counts, sort (number, title, favorites first, recent first),
  favorite stars, recent strip. Counts always shown (`n of 121`).
- **Stage bar:** prev/next (catalogue order), 🎲 shuffle (random game,
  never the current one), keyboard ←/→/`r` shuffle (not while typing,
  modifiers ignored), `/` focuses search, `f` fullscreen stage,
  favorite toggle, reload game, open clean OBS URL, copy OBS link,
  copy OBS+sim link (`?sim=1` forced, +host/+safe checkboxes still apply).
- **Compact status strip** directly under the stage, always visible at
  every width (incl. the 901–1499px band where Status hides behind a
  tab): bridge state, paused yes/no, tally (gifts · coins), multiplier.
  Updated by the same 1.5s status poll; reset to `—` on game switch.
- **Stage fit toggle:** `fit` (default, 1080×1920 scaled into the wrap)
  vs `actual` (true 1080×1920, wrap keeps its height and scrolls
  internally — phone first screen unchanged). Persisted in panel UI state.
- **Manage:** scope switch; gift tiers + gift-name remap (presets are
  the engine's own `config.presets`, shared with in-game host panel);
  keyword; roundSeconds; goalTarget/goalTargets (`100,300,600` list);
  multiplier 1/2/3; cooldowns; profanity/dedupe/emoji-spam/badges;
  TTS; safe-zone guide; sim mode (reloads iframe with `?sim=1`);
  pause/resume; reset game. **Preset load scope** (pass 21, fixes
  load-into-global-only): "Load into: Global defaults / This game only".
  Bridge `preset load` applies the preset to the engine, `configGet`
  reads it back, the panel stores it in the chosen layer (this-game =
  that game's override set, panel-only safe/sim overrides preserved;
  global untouched), switches the editing scope to the target, then
  re-applies the effective set so the other layer still wins where it
  should. Choice persists in panel UI state.
- **Simulate:** viewer name + comment text; comment / like×10 / like×100
  / join / follow / share; gift small/medium/large (coins derived from
  effective thresholds); flood (3× large gifts + likes + comments).
  Events go through `inject` — normal engine gates apply.
- **Status:** current game, bridge state, paused/multiplier/TTS/safe,
  tally (gifts/coins/top), gate stats, collection probe
  (`featuresUI.pass16Probe()` when present), game state snapshot
  (truncated), event log tail (last 50, newest first) with filter
  All / Gift / Comment / System (system = like/join/follow/share/any
  other type), shown-of-total count, and Clear (also resets the
  events-seen counter). Filter persists in panel UI state.

## Failure handling

- Bridge `ready` timeout (8s) → stage overlay with Retry / Open direct;
  panel keeps working (browser/settings still usable offline).
- Settings edits while game loading are queued into the effective set
  and applied on `ready`.
- Clipboard failure falls back to a selectable text field.
- Corrupt panel storage → defaults, never a blank page.

## Verification (`tests/panel.mjs`)

Catalogue `--check` (121 enumerated); panel loads with zero console
errors; search + family counts; switch 001/040/111/119/121 via UI;
sim gift reaches game (event log + tally); global setting persists
across panel reload and applies to game (bridge readback); per-game
override applies only to that game and clears; favorite + recent
persist; keyboard next; OBS link value; shuffle button + `r` (different game
each time); preset save → load into this-game (override set, global
untouched, applied readback) → load into global; log filter
gift/comment/system/all + clear; status strip visible under stage
(desktop + phone first screen); stage actual = 1080 wide + scrollable
→ fit restored; copy OBS+sim link value; screenshots desktop +
390×844. Full harness must stay 121/121.
