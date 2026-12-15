# Needle in a Haystack — TikTok LIVE Game

A needle hides in one square of a 6×6 hay grid (A1–F6). Viewers
comment coordinates to search, ask for hints, send a UFO to lift a
whole patch — or erupt a hay volcano that buries searched squares
again. Whoever reveals the needle is crowned; if the timer runs out,
the needle is revealed and a fresh haystack spawns. Endless rounds,
session finds leaderboard. No elimination.

## How to play (viewers)

- **💬 Comment a coordinate** (`A1`–`F6`, e.g. `C5`) — search that
  square. Your photo marks it; feedback tells you how warm you are
  (🔥 burning / ♨️ warm / 🧊 cold). Duplicate squares are ignored.
  One guess per viewer per cooldown.
- **💬 Comment `HINT`** — a clue glows the needle's quadrant
  (rate-limited per viewer).
- **❤️ Likes** — every 100 likes, a 🌬️ wind gust clears one random
  unsearched patch. If it clears the needle's square, the liker who
  completed the batch is the finder.
- **🎁 Small gift** — 💡 hint (glows the correct quadrant).
- **🎁 Medium gift** — 🛸 UFO beam lifts a 3×3 patch, marking all
  nine squares searched. If the needle is under it, the gifter is
  crowned.
- **🎁 Large gift** — 🌋 hay volcano (sabotage): erupts over a 3×3
  area and re-covers every searched square there. Capped at one
  eruption per interval; extra volcanoes queue and fire in turn.
- **➕ Follow** — one free hint per viewer per round.
- **🔁 Share** — hay-rain flair over the farm.
- **Join** — prompted to comment a square.

The needle glints ✨ periodically so searchers get a fair chance.
Two correct guesses in the same moment: the first received wins, the
second is shown "so close!". Gifts sent during the celebration are
banked and fire on the next haystack — a paid gift never drops.

## Input → action table

| Input | Effect | Notes |
|---|---|---|
| Comment `A1`–`F6` | Search that square | Cooldown per viewer; duplicates ignored |
| Comment `HINT` | Glow the needle's quadrant | Rate-limited |
| Likes (per 100) | 🌬️ Wind gust clears 1 patch | Remainder carries over |
| Gift small | 💡 Hint | Correct quadrant glows |
| Gift medium | 🛸 UFO lifts 3×3 | Gifter crowned if needle inside |
| Gift large | 🌋 Volcano re-covers 3×3 | Sabotage; capped, extras queue |
| Share | 🌾 Hay rain | Flair only, 10s cooldown |
| Follow | 💡 Free hint | Once per viewer per round |
| Join (room entry) | — | "Comment a square" prompt |

All values are suggested defaults (no mapping/timers stated on the
source page) and editable in `SETTINGS` at the top of `game.js`.

## The round loop

New haystack, needle hidden, timer starts → chat guesses, hints, UFO
beams and volcanoes play out → needle found (finder crowned in a gold
frame, needle shown sparkling, top-3 finders podium) or timer expires
(needle revealed, sad trombone) → next round with the needle in a new
spot. Session finds persist across reloads.

HUD: round timer, needle status (HIDDEN/FOUND/REVEALED), searched
count + progress bar, round number, hint strip with the last clue and
warmth feedback, top finders, top searchers, farm feed. Each searched
square wears the searcher's photo.

## Edge cases

- **Spam** — per-viewer guess and hint cooldowns, duplicate
  coordinates ignored, volcano cap with a visible queue.
- **Empty room** — an auto-hint fires after a quiet spell, then a
  Farmhand 🤖 bot guesser searches so the round still resolves. Any
  real guess resets both timers; set `autoHintMs`/`autoGuessMs` to 0
  to disable. Gifts never trigger the fallback.
- **Tie** — first correct guess received wins; a later correct guess
  during the celebration gets "so close!".
- **Disconnect** — round timer and fallback timers freeze; session
  finds persist and restore.
- **Gift during celebration** — banked and applied to the next
  haystack. Volcano over the cap — queued, fires when the cap clears.

## Depth systems (depth pass)

One compact 48px depth strip sits below the header (scene height
unchanged at 966px). All depth words are exact-match chat commands,
intercepted before coordinate/HINT handling — they never search a
square or ask a hint by themselves, and inactive `FENCE`/`LANTERN`/
`FORK` do nothing (no XP).

- **🧲 Glint charge / `MAGNET`** — likes (+1 per 10), plain chat
  (+3, 5s gate), successful guesses (+2), `HINT` asks (+2),
  `MAGNET` pumps (+6, 5s), gifts (+6/+10/+14 by tier), shares and
  follows (+5) raise the glint. At 60–99, `MAGNET` claims it: the
  magnet sweeps 3 random unsearched squares clear for the claimer
  (finding the needle crowns them) and adds +10s to the round
  timer. At 100 unspent a **hay avalanche** re-covers up to 4
  searched squares, floored so at least half the searched squares
  always stay searched — progress is never wiped.
- **🌾 `RAKE` vs 🔍 `SIFT` tactic vote** — first to 3 distinct
  viewers, switchable, 45s. RAKE: wind gusts clear 2 patches
  instead of 1 and the guess cooldown halves (1500→750ms). SIFT:
  hints glow a precise 2×2 patch (4 cells) instead of the 3×3
  quadrant.
- **🐐 Goat hazard** — 3 distinct viewers chanting `GOAT` (or the
  periodic armed herd) lets goats into the haystack; `FENCE` x3
  distinct in 8s mends the fence (+10 glint), or the goats trample:
  glint −15 and up to 3 searched squares re-covered (same
  half-searched floor). 20s chant cooldown.
- **🏮 `LANTERN` comeback** — once half the grid (18/36) is searched
  with the needle still hidden, `LANTERN` x3 distinct lights the
  quadrant hint, clears 2 squares for the third lighter and adds
  +15s. Once per round, re-armed each new haystack.
- **🍴 Golden fork** — every 5 gifts a golden fork appears; `FORK`
  claims it: a shield against the next avalanche or goat trample,
  plus a quadrant hint.
- **🏆 Farmhand XP ranks** — Hay Hand → Searcher → Fork Pro →
  Needle Hunter → Haystack Legend (0/10/25/50/100 XP), persisted in
  localStorage. Finder bonus +25 XP.

Proof: `node tests/depth-097.mjs` (45 checks, screenshots
`tests/screenshots/depth/097-{idle,busy,phone}.png`).

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: grid size, round timer,
guess/hint cooldowns, hint accuracy (quadrant vs half), likes per
gust, UFO/volcano sizes, volcano cap, sparkle frequency, empty-room
fallback timings, large-gift mode. Live keys: click any square to
search it as the streamer, **N** = new haystack, **H** = free hint.

## How to test

```bash
bash tests/run-all.sh 097-needle-in-a-haystack
```

Or open `http://127.0.0.1:8901/games/097-needle-in-a-haystack/?sim=1`
and use the simulator panel.

## Test sequence (`tests/sequences/097-needle-in-a-haystack.json`)

Join prompt, HINT clue, two wrong guesses (A1, F6), a 100-like wind
gust clearing A3, a small-gift hint, a large-gift volcano re-covering
A3, a medium-gift UFO lifting D3–F5, share hay-rain, follow free
hint, another wrong guess (B2), Ava's correct C5 guess crowning her,
Liam's late C5 "so close!", then round 2 starting with a HINT and a
small gift — so the screenshot shows the next haystack underway.

## Judgment calls

- **Join flow / gift table / timers** are not stated on the source
  page; the prompt's suggested defaults are implemented as editable
  settings (coordinate guesses, `HINT`, 100-like gusts, follow =
  free hint, share = flair).
- **Large gift = sabotage** (hay volcano), small/medium = help, per
  the prompt's suggested mapping. Flip `largeGiftMode: 'ufo'` if a
  big gift should help instead.
- **Finder credit** goes to whoever's action reveals the exact
  square (guess, UFO lift, or wind gust). A quadrant hint alone does
  not crown anyone.
- **Seeded needle**: `needleSeed: 2` makes round 1's needle land at
  C5 (and the wind/volcano/UFO targets deterministic) so the demo
  and harness sequence genuinely find it. Set `needleSeed: 0` for
  fully random placement on a real stream.
- **Test scale**: round 45s (real: 3 min), ceremony 3s (real: 15s),
  guess cooldown 1.5s (real: 10s), volcano cap 3s (real: 15s),
  sparkle every 5s (real: ~15s), auto-hint 20s (real: 30s); real
  values are in the settings comments.
- **Music**: no audio files ship (offline rule); the engine synth
  plays rustle chimes, warmth beeps, UFO/volcano stingers and the
  found-it fanfare / expiry trombone.

## Deviation from the prompt

The prompt suggests a 2.5D/3D farm scene (web canvas or Unity) with
hay physics and a drifting camera. This build is a **CSS/emoji
stand-in** native to 9:16: a sunny farm backdrop (sun, clouds, barn,
fence) behind a big golden 6×6 hay-pile grid with coordinate labels,
searched squares flattened with the searcher's photo, quadrant hint
glow, a hovering UFO with a beam cone, a shaking volcano eruption,
needle glints and hay-rain — no external assets, fully offline.
