# 110 Castle Road

A calm bike ride through four painted lands — green meadows, snowy
peaks, sea cliffs, sky islands — to the giant castle before sunset.
No traps, no win/lose: arrival is celebrated, then a new run begins.
Session totals: castles reached + distance travelled. Sunset lighting
progresses across the run and pauses at golden hour until arrival, so
it never goes fully dark mid-run.

## How viewers play
- **Gifts send magic:** small = 💨 tailwind (+speed, stacks to a cap),
  medium = 🛡️ shield bubble, large = 🎈 hot-air balloon scenic flight,
  2000+ coins = 🐉 sky dragon. Balloon/dragon queue FIFO instead of
  overlapping; effect timers pause at campfires; overflow carries
  into the next run — paid gifts never drop.
- **Comments** float as named petals/fireflies on the road; during a
  campfire rest, a comment seats you at the fire with name + avatar
  (one seat per viewer per rest, overflow counted).
- **Likes** fill the scenery meter (100 = petal bloom). **Follow**
  lights a named lantern on the path. **Share** bursts petals.
  **Join** floats a firefly welcome. No sign-up step.
- **Streamer:** autopilot rides unattended by default (prompt: either
  can ride); hold Space / Pedal to add speed, `C` calls a rest,
  autopilot toggle button. Gifts never trigger the fallback.

## Judgment calls / defaults
- Four gift effects on three engine tiers: dragon sits above a coin
  threshold (`dragonCoinsThreshold: 2000`), the rest map by tier in
  `giftByTier` — both editable in SETTINGS.
- Calm mode is locked on by default (prompt: no traps): wind gusts
  are visual only and the shield is cosmetic. Flip `calmMode: false`
  and gusts slow the rider unless a shield blocks one.
- Test-shortened scales (real values in SETTINGS comments): land
  distance/speed compressed so a full 4-land run + 3 campfires +
  arrival fits the harness; rest 2.4 s (real 60 s), tailwind 2.5 s
  (real 10 s), balloon 2.2 s (real 8 s), dragon 3 s (real 10 s),
  ceremony 4.5 s (real 15 s). For a real stream raise `landDistance`
  and lower `baseSpeed` to ~3–5 min per land.
- `rotateLandOrder` optionally starts each run one land later.
  Progress (land, distance, castles, lanterns, boards) persists
  30 min across disconnects/reloads.

## Deviation
Prompt recommends Unity/Godot painted 3D. This is a canvas stand-in:
parallax painted layers per land, emoji rider/balloon/dragon/castle,
engine synth audio only (soft chimes, no music/birdsong files),
fully offline.

## Test
`bash tests/run-all.sh 110-castle-road` — sequence rides all four
lands, seats commenters at three campfires, fires tailwind, shield,
balloon and dragon gifts, and reaches the castle arrival ceremony.

## Depth pass
Calm/no-fail systems layered on the ride (`calmMode` stays locked on;
penalties only ease speed / scatter scenery floored at 0 — distance,
land/arrival progress and queued paid gifts are never taken). Depth
words are exact-match and intercepted before comment petal/campfire
seating, so they never float as a petal and never take a seat:
- **LANTERN** — lantern charge from pumps (+6), plain chat (+3),
  gifts (+6/+10/+14), likes (+1/10), share/follow (+5). Claim at
  60–99: +4 s tailwind, +40 scenery, claimer's lantern lit. At 100
  unspent: petal scatter (scenery −20 floored, speed ×0.75 for 4 s).
- **GALLOP / STROLL** — first-to-3 distinct pace vote, switchable,
  45 s: gallop speed ×1.25; stroll speed ×0.85 but likes fill
  scenery ×2.
- **MIST vs BELLS** — MIST ×3 distinct (or periodic mist while
  riding) vs BELLS ×3 in 8 s (+10 charge); expiry settles gentle
  (charge/scenery −15 floored, speed ×0.7 for 4 s). Shield absorbs.
- **SECONDWIND** — comeback ×3 on a long stretch far from the
  castle (40%+ into a land, 90 m+ to go): +5 s tailwind, +30
  scenery, +10 charge. Once per land, re-armed each land/run.
- **GOLDENKEY** — golden key every 5 gifts: shield vs next
  scatter/mist, +2.5 s tailwind, +20 scenery.
- **Road Crew XP** — ranks Wanderer → Sunset Legend, persisted in
  localStorage (`110-castle-road-crew`); reset clears depth + XP.
One 48 px depth strip between header and scene (scene height
unchanged at 1540 px at 1080×1920). Proof: `node tests/depth-110.mjs`
(50 checks + idle/busy/phone screenshots in `tests/screenshots/depth/`).
