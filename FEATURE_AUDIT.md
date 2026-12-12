# Feature audit vs interactive TikTok game spec — 2026-12-09

Read-only audit. Engine read in full (`engine/tiklive.js` 910 lines,
`engine/pass4.css`, `engine/mascot3d.js` head, `docs/CONNECTOR.md`), sample
games across ranges (001, 045, 061, 076, 090, 091, 119, 120), grep counts
across all 120 `games/*/game.js` (+ index.html/style.css where noted).
Counts taken while pass 10 was editing — treat ±2 as noise. No code changed.

## Summary

| # | Feature | Verdict | Evidence |
|---|---------|---------|----------|
| 1 | Dual-loop free + paid inputs | **HAVE** | All 120 handle comment, like, gift, follow, share, join (120/120 each). Engine event bus + like batching (67/120 use likeMeter). |
| 2 | Tiered gift scaling | **HAVE** (coin tiers) / PARTIAL (named gifts) | Engine tiers small 1–99 / medium 100–499 / large 500+, thresholds editable (`setTierThresholds`); 117/120 games branch on tier, 102/120 read raw coins. But event shape has no gift name/id — "Rose does X, Lion does Y" mapping is impossible today; only coin value. |
| 3 | Remappable presets, swap mid-stream | **MISSING** | 0/120 preset/remap. Each game hardcodes a `SETTINGS` object (120/120) exposed read-only via `registerGame`; no host UI, no persistence of host changes, no preset swap. Tier thresholds are the only runtime knob and nothing calls it. |
| 4 | Viewer avatar + handle on spawned entities | **PARTIAL** | Engine `avatarHTML` (photo + initial fallback, never broken img) used 94/120; `photoUrl` referenced 119/120, `viewer.name` 120/120. Canvas `drawImage` (PFP stamped on entity) only 43/120 — DOM games stamp, canvas games mostly draw name/initial. Simulator viewers have no photos, so real PFP path is untested visually. |
| 5 | Micro-feedback / audio juice / TTS | **HAVE** feedback+audio, **PARTIAL** TTS | Floats 111/120, combo 93/120, engine WebAudio synth (pop/chaChing/fanfare/sad, no files) used 120/120, mascot reacts (celebrate/wave/talk-on-comment) 119/120 pages load mascot3d. TTS (`speechSynthesis`) only 4/120 (076, 091, 119, 120), each hand-rolled. |
| 6 | Leaderboards + MVP spotlights | **PARTIAL** | Engine `leaderboard()` helper used 89/120, MVP/streak mentions 61/120, recap/ceremony 106/120. **But pass4.css hides `.tl-leaderboard`/feed columns from the OBS view** (`display:none!important`) — data tracked, not visible live; only recap shows winners. Spec wants live rivalry visible. |
| 7 | 9:16 + safe zones | **HAVE** 9:16, **PARTIAL** safe zones | Every game is a 1080×1920 stage, engine scales to fit. No engine safe-zone insets: prompt/CTA sits at stage bottom where TikTok's chat box + action rail overlay it; only 15 files mention safe-zone/chat-box at all. No 16:9 or 1:1 mode. |
| 8 | Always-visible action legend | **PARTIAL** | CTA/prompt line exists broadly and often maps actions well (e.g. 045: "🎁 Small +1 chest, medium +3, large +5 • ❤️ 25 likes = +1 • 💬 OPEN + name…"). But it's free text per game, not a standardized gift-icon legend; `legend` class in 53/120 CSS, 12/120 HTML. Quality/readability varies; no engine component. |
| 9 | High-contrast readable states | **HAVE** | Passes 4–10: 40px prompt, glass HUD, one transient card (arbitration), float registry, progressBar helper 64/120. Verified by flood screenshots 120/120. |
| 10 | Help vs sabotage tension | **PARTIAL** (by design) | Sabotage vocabulary (bomb/meteor/attack/tnt) in 38/120. Present where the archetype fits; not a universal layer. Fine — not every game should have it — but no engine sabotage primitive to add it cheaply. |
| 11 | Team battles | **PARTIAL** (by design) | `team` in 24/120 (001 Team Clash, 008 Flag Wars, 061 Country Rumble…). Archetype-dependent, same note as above. |
| 12 | 1–5 min rounds + rubber-banding | **HAVE** rounds, **PARTIAL** rubber-band | Round/timer logic 120/120 (001: 3-min rounds, victory screen, auto-restart is typical). Sudden-death/multiplier/comeback only 33/120; wheel/gacha randomizer 54/120. Latecomer flip mechanic not standard. |
| 13 | Streamer-vs-streamer multiplayer | **MISSING** | No networking at all — zero backend by design (README). No relay, no shared state, no audience-vs-audience. Biggest build on the list. |
| 14 | Cooldowns + priority queues | **HAVE** cooldowns, **PARTIAL** priority | Engine `createCooldowns` used 93/120; per-gift cooldowns in SETTINGS (001: 1s/1.5s/2s by tier). Engine `createQueue` is FIFO only (63/120 use it) — no priority override (whale gift jumping the queue). Card arbitration priority is display-only, not event processing. |
| 15 | Spam + profanity filtering | **MISSING** (engine) | Profanity/blocklist in only 4/120 games, nothing in engine `emit()`/`normalise()`. Duplicate handling 74/120 ad hoc; CONNECTOR.md explicitly pushes dedupe onto the adapter. Comment text reaches screen/TTS unfiltered. |
| 16 | Host-presence hooks | **PARTIAL** | Click/keyboard handlers 108/120, `?sim=1` panel gives host manual inject/mute/reset, mascot talks on comments. But no standardized host panel (pause round, manual trigger, multiplier, "host plays" switch) and nothing discourages unattended running. |
| 17 | Zero-install browser source | **HAVE** | Static HTML/JS, no build, no deps beyond vendored three.js; OBS/TikTok LIVE Studio browser source at 1080×1920, GitHub Pages hosting. No desktop launcher / mobile screen-share path (browser source only). |
| 18 | Offline sim / test mode | **HAVE** | `?sim=1` panel on every game (comment/like/follow/share/join, 3 gift tiers, disconnect/reconnect, demo sequence), `window.__tiklive.inject/runSequence`, scripted test sequences, harness 120/120. Best-in-class vs spec. |
| 19 | Multi-platform merging + badges | **MISSING** | Event shape has no `platform` field; no YouTube/Twitch adapter, no platform badges anywhere ("twitch" grep hits are ear-twitch animations). CONNECTOR.md documents a TikTok-only adapter that doesn't exist yet either — real connection itself is still a documented hook, not shipped. |

**Score: 7 HAVE, 9 PARTIAL, 3 MISSING** (presets, streamer-vs-streamer,
spam/profanity filter — plus multi-platform makes 4 if counted separately
from the connector hook).

## Prioritized engine-level plan

One engine change should light up all 120. Ordered by value ÷ effort.
Nothing here needs per-game rewrites except where noted.

1. **Event shape v2 + emit() gate** (`tiklive.js` `normalise`/`emit`):
   add `giftName`, `giftId`, `platform` fields (back-compatible, default
   `''`/`'tiktok'`); profanity/spam filter + duplicate-command suppression
   + emoji-only drop inside `emit()` before handlers. Fixes #15 outright,
   unblocks named-gift mapping (#2) and platform badges (#19). One file.
2. **Standard action-legend bar** (engine component + pass4.css): games
   already declare tier labels in SETTINGS (001 `giftAttacks.small.label`
   etc.) — engine renders a fixed legend strip (🌹 small = Strike ·
   🎁 medium = Area Blast · 🦁 large = Heavy Strike · ❤️ likes · 💬 join
   keyword) from a small per-game declaration, falling back to tier names.
   Fixes #8 for all 120, 3-second readability. Per-game touch: one
   `legend:` object or reuse existing labels where present.
3. **Safe-zone insets** (pass4.css): CSS vars `--tl-safe-bottom` etc.
   reserving TikTok chat-box (bottom-left) and action-rail (bottom-right)
   space; prompt/CTA/mascot anchor above the inset; `?safe=1` overlay
   guide for host framing. Fixes #7 without touching game logic.
4. **Live MVP strip** (engine + pass4.css): compact top-3 contributor
   strip (avatar + name + coins) fed by engine-side gift tally in `emit()`
   — no game code needed; replaces the hidden leaderboard with a visible
   one-line rivalry bar. Fixes #6.
5. **Host config + presets** (engine): `TikLive.config` — persist host
   overrides (tier thresholds, round length, gift→tier remap, keyword)
   to localStorage, apply live, named presets swap without reload; small
   host panel behind `?host=1` / hotkey. Fixes #3; SETTINGS already
   exposed per game, so panel can render generically.
6. **TTS in the audio bus** (engine): `audio.say(text, {priority})` with
   queue, rate limit, profanity-filtered (depends on #1), mute-aware;
   auto-announce large gifts / MVP changes opt-in per game. Fixes #5 TTS
   for all 120; retire the 4 hand-rolled copies.
7. **Priority queue** (engine): extend `createQueue` with priority lanes
   (large gift > medium > small > free) + per-lane caps; games already
   calling `push` get it free, opt-in `push(item, pri)`. Fixes #14.
8. **Canvas avatar helper** (engine): `TikLive.avatarImage(viewer)` —
   cached, CORS-safe Image with initial-disc fallback drawn to canvas, so
   canvas games stamp PFPs like DOM games do. Lifts #4 from 43 → ~120.
9. **Host-presence panel** (engine, rides on #5 panel): pause/resume
   round, manual event triggers, sudden-death multiplier button,
   "host cam" safe area toggle. Fixes #16; multiplier button also
   standardizes rubber-banding (#12) as a host lever.
10. **Real connector + multi-platform** (new `connector/` adapter, per
    CONNECTOR.md): TikTok LIVE first (giftName/platform populated),
    then YouTube/Twitch adapters emitting the same shape; badge rendering
    in avatarHTML/feed from `platform`. Fixes #19 and makes #2/#4 real
    instead of simulated. Needs a maintained connector lib + host login —
    the only item with external dependency.
11. **Streamer-vs-streamer** (new relay service): shared-state websocket
    relay, room codes, audience score sync. Deliberately last: breaks
    zero-backend, biggest build, only worth it after 1–10 ship.

Archetype features (#10 sabotage, #11 teams) stay per-game by design —
the plan above deliberately doesn't force them into games that don't fit.

## Post-implementation verdicts — pass 11 (2026-12-10)

Engine v1.1.0 (`engine/tiklive.js`) + `engine/features-ui.js/.css`, loaded
for all 120 games; harness extended with engine feature checks, 120/120
PASS (Worker C). Flood screenshots `tests/screenshots/pass11/*-mid.png`
enumerated 120, legend + MVP strip vision-verified in every game.
Counts below are grep counts over `games/*/game.js` taken 2026-12-10.
This section supersedes the verdicts above where they differ.

| Plan item | Verdict | Evidence / honest limit |
|---|---|---|
| 1. Event v2 + emit() filter | **HAVE** | `giftName`/`giftId`/`platform` defaulted in normalise (`platform:'tiktok'`), profanity mask + duplicate-command + emoji-spam suppression in `emit()`, harness-probed. Real gift names only arrive once a connector feeds them (item 10) — sim/host remap can set them today. |
| 2. Action legend bar | **HAVE** | Engine legend pill (🌹/🎁/🦁 tier labels from SETTINGS/remap + ❤️ likes + 💬 keyword) rendered in 120/120 flood screenshots. Long labels truncate/shrink-to-fit; in ~a quarter of games it sits over a secondary header stat (readable, not hidden). |
| 3. Safe-zone insets | **PARTIAL** | `--tl-safe-*` vars + `?safe=1` guide (HEADER/CHAT/ICONS zones, proof shot) shipped; legend/MVP/host anchor below the header. Pass 12: DOM prompt/CTA/join auto-lifted above chat inset (bottom <=1400 stage, cluster-aware) all 120, legend/MVP stack arbitrated below header stats/titles; canvas-drawn prompts (119) and footer bars remain, prompt right edge under action rail. No 16:9/1:1 mode. |
| 4. Live MVP strip | **HAVE** | Engine gift tally in `emit()` + top-3 strip (avatar initial/photo, name, coins, streak) visible after gifts in 120/120 flood shots; hidden before first gift. |
| 5. Host config + presets | **PARTIAL** | `TikLive.config` persists tier thresholds, gift-name→tier remap, keyword, cooldowns, multiplier, TTS on/off to localStorage; named presets save/load/delete/swap live (harness round-trip PASS); `?host=1` panel edits them. Pass 12: roundSeconds knob/helper shipped; Pass 13: wired into 69/120 games' main round timers (51 goal/endless exceptions documented, default identical, spot-probed 13 games) + engine like-cooldown gate (cooldowns.likeMs, default off). |
| 6. TTS in audio bus | **HAVE** (opt-in) | `audio.say`/`TikLive.tts`, queue + priority + `cooldowns.ttsMs` rate limit + profanity-filtered + mute-aware, **default OFF** until host enables. Pass 12: 4 hand-rolled copies (076/091/119/120) migrated to engine bus, 0 speechSynthesis in games, toggles preserved. No game auto-announces by default. |
| 7. Priority queue | **HAVE** (engine) | `createQueue` priority lanes + per-lane caps + lowest-lane eviction; `push(item, pri)` opt-in, existing FIFO callers (63/120 use createQueue) unchanged until they pass a priority. Harness checks lane order. |
| 8. Canvas avatar helper | **PARTIAL** | Engine `drawAvatar`/`avatarImage` (cached, initial-disc fallback) shipped, Pass 13: wired **103/120** (53->103, discs >=44 stage px where layout allows), `avatarHTML` 94/120; remaining 17 no stable canvas viewer-name site, DOM avatar is representation. Real-PFP path tested with tests/fixtures/test-pfp.png, proof shots 004/111/112 pixel-verified. |
| 9. Host-presence panel | **HAVE** | `?host=1` / H key: pause/resume (events held + replayed), 1x/2x/3x sudden-death multiplier, manual triggers (like/comment/gift tiers/follow/share), tier/remap/keyword/cooldown fields, presets, safe-guide + TTS toggles (proof shot). Hidden from OBS by default; no "host cam" area beyond the safe guide. |
| 10. Real connector + multi-platform | **MISSING** (by design, field ready) | No TikTok/YouTube/Twitch adapter shipped — still the documented hook in `docs/CONNECTOR.md`. Ready for it: event `platform` field end-to-end (normalise → tally → avatarHTML badge, `platformBadges` config), giftName/giftId populated by whoever emits. Badge rendering exists; nothing real emits a non-TikTok platform yet. |
| 11. Streamer-vs-streamer | **MISSING** (by design) | No relay, no shared state, zero-backend kept. Unchanged from audit; still the biggest build, deliberately last. |

Archetype items unchanged: sabotage (#10 in audit table) and teams (#11)
remain per-game by design; rubber-banding (#12) gains the host multiplier
lever but no standard latecomer mechanic.

**Score after pass 11 (plan items 1–9): 6 HAVE, 3 PARTIAL**
(safe zones, config scope, canvas-avatar wiring), **0 MISSING**.
Items 10–11 remain MISSING by design, with the platform/gift-name fields
and badge rendering ready for a connector.

## Pass 14 update (2026-12-10)
Safe zones: status/moment/footer/stat bars anywhere in stage cluster-lift with prompt (footersClear probe; flood probe 118/120, 019/027 guard-drop), prompt band backdrop behind lifted cluster. Config: goalTarget knob/helper/host field; wired 36/51 no-timer games (17 in 001-060, 19 in 061-120), 15 documented no sensible single goal (incl. goal arrays 088/111/119) — host panel shows no-op hint. Avatar: disc caps/hierarchy in dense pills both ranges; DOM-avatar representation verified for remaining 17 no-drawAvatar games (021 fixed; 038 hidden container, 003/025 none). Score unchanged: 6 HAVE, 3 PARTIAL, 0 MISSING (items 1-9); connector + streamer-vs-streamer MISSING by design.

Pass 15 (2026-12-11): goal arrays 088/111/119 host-configurable (config.goalTargets[] + TikLive.goalScale, defaults exact, probes PASS); 003/025 avatar tags, 038 avatar strip resurfaced; prompt band z24 above scene art; 019/027 footer lift root-cause fixed (arbitration translate preservation + inline-parent lift). Score unchanged 6 HAVE, 3 PARTIAL, 0 MISSING (items 1-9).

Pass 16 (2026-12-11, army-live study): identity/retention layer engine-wide — drawAvatarHead PFP-head bodies (helper + 003/025 wired + DOM queue walkers all 120), numbered ENLISTMENT ORDER ceremony card on large gifts (role by tier, stamp, arbitrated), SERVICE RECORD collection bar (roles/12 + sequential No., localStorage per game), queue walk-in theatre, mascot speech bubbles, ambient marching strip. Harness checks enrolment/ceremony/persistence. Score unchanged 6 HAVE, 3 PARTIAL, 0 MISSING (items 1-9); connector + streamer-vs-streamer MISSING by design.

Pass 17 (2026-12-11, Pebbleton live study): game 121 Pebbleton added (121 games) — comment-as-input loop (rule -> entry form -> generated job -> officer verdict -> citizen ID), coffee/mood like-meter with approval window, gift skip-line + gold ID. Exercises engine legend labels (Skip line/Gold ID/Coffee/RULE), TTS bus default-off, card arbitration (ID pri 3), floats registry, persistence. Score unchanged 6 HAVE, 3 PARTIAL, 0 MISSING (items 1-9); connector + streamer-vs-streamer MISSING by design.
Pass 17b (2026-12-11): pass-16 layer themed per game family (15 families: ceremony title/roles/stamp, collection label, speech lines; battle only keeps military), suppressed on 121 Pebbleton (own ID), burst queue walkers on ground path, collection bar rail-clear verified real-OBS no-sim. Harness 121/121, flood 121 vision-read. Score unchanged.
Pass 18 (2026-12-11): ceremony/collection bespoke per game 001-120 (unique title/collect/stamp 120/120, unique role sets, 063/075/117/113 borderlines corrected), per-game speech top 33, walker labels/feet/slot fix, dense-flood fixes 051/072/075/077. Harness 121/121, flood 121 vision-read. Score unchanged 6 HAVE, 3 PARTIAL, 0 MISSING (items 1-9); connector + streamer-vs-streamer MISSING by design.
Pass 19 (2026-12-11): bespoke mascot speech 120/120 (+121 own), role names 1440/1440 unique, ceremony card queue (cap 3, yields-wait vs pri3 modal, proof script), walker word-boundary names, worst-15 scene density round 2. Harness 121/121 sequential, flood 121 vision-read. Score unchanged 6 HAVE, 3 PARTIAL, 0 MISSING (items 1-9); connector + streamer-vs-streamer MISSING by design.
Pass 20 (2026-12-11): united control panel panel.html for all 121 (generated catalogue + drift check, framed-only panel bridge, global/per-game settings layers, presets, sim/flood, status/event log, OBS link). Panel test PASS, harness assembled 121/121. Score unchanged 6 HAVE, 3 PARTIAL, 0 MISSING (items 1-9); connector + streamer-vs-streamer MISSING by design.
