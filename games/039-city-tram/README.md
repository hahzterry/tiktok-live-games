# City Tram — TikTok LIVE Game

A charming stylised tram ride through a scrolling city street. Viewers
board with their photo, likes are the gas, the tram stops at every
station, and the No. 1 passenger drives.

## How to play (viewers)

- **Comment `RIDE`** — boards the tram (visible through the windows
  with photo + name, plus a stamp at every station reached). One seat
  per viewer; 30 visible passengers, the rest shown as "+N riders".
- **❤️ Likes** — gas. +1 gas per like; the tank holds 100 and burns
  2/second while moving, so the chat must sustain ~2 likes/second.
- **🎁 Small gift** — fuel can, +25 gas.
- **🎁 Medium gift** — express pass: the tram skips the next station
  stop (no dwell, straight on — the station still counts and stamps
  are still earned).
- **🎁 Large gift** — golden tram skin for 60s + 100 gas.
- **🔁 Share** — +10 gas. **➕ Follow** — boards immediately + 10 gas.
- **Join / other comment** — waits at the next station, invited to
  type `RIDE`.
- **Driver** — the viewer with the most likes in the current leg is
  shown in the driver's cab and named on screen (setting:
  `driverRule` — most likes / top gifter / first boarder; ties go to
  the earlier boarder).

## Depth systems (exact-match chat words, never collide with `RIDE`)

- **🔔 Bell meter + `DING`** — comments/RIDE (+3, 5s per-viewer cooldown),
  likes (+1 per 10, cap 25), gifts (+8/+12/+18 by tier), share (+5) and
  follow (+8) charge the bell. At **60–99** anyone can type `DING`:
  +30 gas, an express pass, and every rider +1 stamp. Let it hit **100**
  unspent and a **power surge** blows: −20 gas and the tram crawls
  (×0.6) for 12s.
- **🌳 `SCENIC` vs ⚡ `RAPID` route vote** — switchable votes; **3 votes**
  (and the lead) sets the mode until the vote changes. SCENIC = double
  stamps at every station; RAPID = legs 25% faster.
- **🚧 Traffic jam vs `CLEAR` ×3** — a jam blocks the road every ~60s
  (first at ~50s; chat can also summon one with `JAM`, 20s cooldown).
  The tram crawls (×0.45) for a 15s window; 3 distinct `CLEAR` marshals
  wave it through, otherwise the jam idles away 15 gas.
- **🙌 `PUSH` ×3 comeback** — when 2+ viewers are left waiting on the
  platform, PUSH opens once per route: 3 distinct pushers board every
  left-behind rider and add +20 gas.
- **🎟️ Golden ticket** — every 5th gift drops one (max 3 pending);
  first exact `TICKET` claims it: boards you, +50 gas, +2 stamps.
- **🏆 Tram Crew ranks/XP** — XP for comments, boarding, votes, gifts,
  shares, follows and depth plays; ranks Passenger → Regular (10) →
  Conductor (25) → Stationmaster (50) → Tram Legend (100), persisted in
  `localStorage` (`039-city-tram-crew`). Bell/vote/jam/push reset each
  new route; crew XP and unclaimed tickets persist.
- One compact 48px depth strip under the header shows bell / vote /
  context (PUSH, CLEAR or ticket progress) / top crew member. Header and
  bottom padding were compacted to pay for it — the scene grew
  (1417px → 1495px at 1080×1920), it did not shrink.

## The loop

Depart when gas is above 10 → travel one leg → arrive, doors open,
station card shows, every rider earns a stamp → depart again. After
the 8th station a route-complete celebration plays and the route
restarts in a new city theme (auto-rotating London → Bangkok →
Toronto → Tokyo, each with its own station names, signage language
and tram livery).

## Edge cases

- **Empty tank** — the tram coasts to the next station at reduced
  speed and waits there until likes refill the tank above 10. No
  game over; the journey pauses, it does not end.
- **Empty room** — autopilot gas trickle (1.5/s) keeps the tram
  touring, with three NPC passengers (Momo, Pip, Suki) visible.
- **Disconnect** — the tram freezes in place; gas and passengers are
  preserved and it resumes on reconnect.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: boarding word,
city theme (`auto` rotates per route, or pin one city), stations per
theme, gas capacity / consumption / like value, gift effects, golden
skin duration, passenger cap, driver rule, stall and autopilot
rates, leg travel time.

## How to test

```bash
bash tests/run-all.sh 039-city-tram
node tests/depth-039.mjs   # depth proof: 31 checks + screenshots/depth/039-*.png
```

Or open `http://127.0.0.1:8901/games/039-city-tram/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/039-city-tram.json`)

Covers: join, `RIDE` boarding (two viewers), likes (gas + driver
race), small / medium / large gifts (fuel can, express pass, golden
tram), share, follow (boards immediately), a platform comment
(waiting), and more likes. The harness asserts gas, passengers,
driver, station progress and gift counters change.

## Judgment calls

- **Leg time is 6s in the test default** (`legDurationMs: 6000`) so
  the harness can see station arrivals; the prompt suggests 20–40s
  per leg for a real stream — set it there.
- **"Stalls at the current station"** is implemented as coasting to
  the next station on an empty tank and waiting there for gas, so
  the tram is never left stranded mid-street with its doors closed.
- **Express pass** skips the dwell (the stop), not the station
  itself — the station still counts toward route progress and
  stamps are still earned.

## Deviation from the prompt

The prompt recommends Unity/Godot for a 3D tram. This build is a
**canvas-drawn stylised tram** — detailed passengers (faces, hair,
outfits, expressions, waving; photo when provided) in lit windows,
capped driver in the cab, opening doors, destination blind, layered
parallax city with per-city landmark + shopfronts, platform foreground
(waiting riders, bench, pigeons, route-progress dots), particles and
floaters on board/like/gift/share/arrive — no external assets, works
fully offline.
