# Pagoda Builders — TikTok LIVE Game

A Thai pagoda-building battle where Gold, Red and Green teams
build one golden chedi together: chat, likes and สาธุ help for
free, gifts raise whole tiers, and at 100% the celebration begins
(fireworks, golden glow, top builders shown). No lose condition
and no timer by default, so the build always completes; after the
celebration a new chedi starts with the teams reset, keeping a
session count of completed chedis.

## How to play (viewers)

- **💬 Comment `GOLD`, `RED` or `GREEN`** — joins that team as a
  builder with your name + photo at the chedi base in your team
  colour. The Thai colour words work too: `ทอง` (gold), `แดง`
  (red), `เขียว` (green). Exact keywords are not stated on the
  source page; these are the suggested defaults, editable in
  settings. Switching teams is allowed but resets your team
  contribution.
- **🙏 Comment `สาธุ`** — free help for everyone: shared build
  progress plus a merit point for you (5s per-viewer cooldown).
  Works with or without a team; teamless viewers are placed on
  the smallest team so their merit counts somewhere.
- **🧱 Any other comment** — lays a brick: +1 team point and
  shared progress (2s per-viewer cooldown). Teamless chat still
  adds shared progress.
- **❤️ Likes** — every 20 likes = build progress, credited to
  the liker's team.
- **🎁 Gifts** — building boosts (table below). A gifter with no
  team joins the smallest team.
- **🔁 Share** — build boost + team points (10s cooldown).
- **➕ Follow** — joins a team (the smallest, if new) starting
  with +10 team points.
- **Join** — a builder walks onto the site (cosmetic).

## Depth pass (bespoke site systems)

- **🔔 Merit glow / `CHIME`** — chat, สาธุ, likes, gifts, shares and
  follows charge the merit glow; `CHIME` under 60 taps the temple bell
  (+6 glow, 5s per-viewer, joins the smallest team if new). At **60-99**
  `CHIME` rings the bell: **+4 build, +15 team points and +1 merit** for
  the ringer. At **100 unspent** the bamboo scaffold sways: **-4 build**.
- **🗳️ `GILD` vs `MORTAR` vote** — first to 3 distinct voters (switchable)
  sets the site finish for 45s: GILD = every gift +5 bonus team points in
  gold leaf; MORTAR = every สาธุ +5 bonus team points, bonds strengthened.
- **🌧️ Monsoon vs `TARP` x3** — a monsoon gust rolls in periodically (or
  chat-spotted with `MONSOON` once 3+ real builders stand); 3 distinct
  `TARP` in 8s covers the fresh mortar (+10 glow), otherwise the rain
  costs **-3 build** and soaks the leading team's top builder for
  **-10 team points**.
- **🏗️ `HOIST` x3 comeback** — once a team trails the leader by 30+ team
  points, `HOIST` x3 lifts its top builder **+25 team points** and the
  chedi **+3 build**, once per chedi.
- **✨ Golden trowel / `TROWEL`** — every 5th gift raises a golden trowel;
  first `TROWEL` claims it: front of the base, +20 team points, +1 merit,
  and a shield against the next scaffold-sway or monsoon penalty.
- **🏆 Site Crew ranks** — XP for charging, voting, ringing, tarping,
  hoisting, claiming and gifting (Brickhand → Mortar Hand → Gilder →
  Scaffold Master → Master Builder), persisted in localStorage across
  chedis and reloads.

All depth words are exact-match only (they never collide with
`GOLD`/`RED`/`GREEN`/สาธุ) and are no-ops during the celebration. One
compact 48px strip under the header shows glow, vote, hazard/hoist/trowel
context and the top crew member; the scene height is unchanged.
Proof: `node tests/depth-060.mjs`, screenshots
`tests/screenshots/depth/060-*.png`.

## Input → action table

Build progress is points toward `chediGoalPoints`; percent =
points ÷ goal. Team points are separate and decide the top team.

| Input | Build points | Team points | Cooldown |
|---|---|---|---|
| Comment team word (`GOLD`/`RED`/`GREEN`, `ทอง`/`แดง`/`เขียว`) | — (joins team) | — | Once per chedi; switching resets your team points |
| Comment `สาธุ` | +2 shared | +5 | 5s per viewer |
| Comment (any other) | +1 shared (a brick) | +1 | 2s per viewer |
| Like (tap) | +1 per 20 likes | +2 per 20 likes | Batched per viewer |
| Gift small (1–99) | +6 — a row of bricks | +10 | Queued in arrival order |
| Gift medium (100–499) | +14 — a golden tier section | +50 | Queued |
| Gift large (500+) | +28 — a spire piece | +150 | Queued |
| Share | +3 | +20 | 10s per viewer |
| Follow | +2 (new builders) | +10 | — |
| Join (room entry) | — | — | Cosmetic only |

## The build loop

Teams form → building phase with continuous shared progress from
all inputs (the chedi rises tier by tier — 7 modular tiers plus
the spire, a bell chime at each tier completion) → 100% fires the
celebration (fireworks, golden glow, gong, top team and top
builder per team, who wear a 👑 golden helmet at the base) →
next chedi begins with teams and builders reset. The build only
starts once ≥1 viewer joins a team. Optional race mode:
`buildTimerMs` (default 0 = off) — at expiry the team with the
highest contribution is declared top builders. Ties for top team
or top builder go to whoever reached the score first.

## Edge cases

- **Spam** — per-viewer comment (2s) and สาธุ (5s) cooldowns,
  share cooldown, likes batched per viewer, gift effects queued.
- **Empty room** — three AI house builders (Niran, Malee,
  Arthit, one per team) stand at the base and lay a brick every
  few seconds once the build has started, so the chedi visibly
  grows in a quiet room; AI builders are never ranked and never
  wear the golden helmet.
- **Thai text** — สาธุ and the Thai colour words are rendered
  with a Thai-capable font stack and matched as substrings.
- **Disconnect** — timers freeze; build %, team points and
  builders are saved (on events and every 30s) and restored on
  reconnect/restart.
- **Builder cap** — 30 builders shown at the base; the HUD count
  keeps the true total.

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: team keywords
(including Thai words and สาธุ handling), every build/team point
value, cooldowns, likes-per-point, gift→build mapping, chedi
goal and tier count, build timer on/off and length, celebration
length, auto-start next chedi, builder cap, AI builders and
their brick interval.

## How to test

```bash
bash tests/run-all.sh 060-pagoda-builders
```

Or open `http://127.0.0.1:8901/games/060-pagoda-builders/?sim=1`
and use the simulator panel.

## Test sequence (`tests/sequences/060-pagoda-builders.json`)

Join, team joins by English (`GOLD`/`RED`/`GREEN`) and Thai
(`ทอง`, `เขียว`) keywords, สาธุ from several viewers, likes,
small / medium / large gifts (brick row, golden tier, spire
piece), share, follow, a plain brick comment, more likes, a
second medium gift and a final สาธุ. The sequence drives the
build to 100% inside the harness window, so the screenshot shows
the completed golden chedi and the celebration overlay naming
the top team and top builders.

## Judgment calls

- **Team keywords** are not stated on the source page; `GOLD` /
  `RED` / `GREEN` plus the Thai colour words `ทอง` / `แดง` /
  `เขียว` are the suggested defaults, all editable.
- **Gift→build mapping** is not stated either; small = brick
  row, medium = golden tier, large = spire piece, with values as
  settings, per the prompt's suggestion.
- **Progress scale**: gains are build points toward
  `chediGoalPoints`, test-friendly at 80 so the harness reaches
  the celebration; set 800 for a real 4–8 minute build (the
  สาธุ/like/share percentages in the prompt then land near their
  suggested values). Celebration is 12s in the test default
  (real 30s).
- **Teamless helpers**: สาธุ, gifts, shares and follows from a
  viewer with no team place them on the smallest team so their
  contribution is credited; plain teamless chat adds shared
  progress only and prompts them to pick a colour.
- **Follow for an existing builder** adds +10 team points (the
  "starts with" bonus) but no extra build points.
- **Music**: no audio files ship (offline rule); the engine
  synth plays brick pops, tier bells and a gong + fanfare at
  100%. A streamer-supplied track can play under the OBS source.

## Deviation from the prompt

The prompt calls for a 3D Thai temple scene (Unity/Godot). This
build is a **canvas stand-in**: a golden chedi (lotus base, seven
terraces with bamboo scaffolding on unfinished tiers, bell dome,
ringed spire) rising tier by tier between Thai wat halls and
palms, team-coloured builders with helmets (golden crown-helmets
for team tops) carrying bricks or wai-ing, a crane, marigold
garlands, incense smoke, flying bricks, fireworks and confetti —
original art, no external assets, fully offline.
