# Grand Prix — TikTok LIVE Game

An F1-style Grand Prix: viewers comment to claim a car, the timing
tower shows live gaps, and gifts hand their driver DRS, nitro and
rockets. First car home after the set laps wins the podium.

## How to play (viewers)

- **💬 Comment (any)** — claims a car: your name/photo rides on the
  cockpit and in the timing tower. Grid is capped (8); a comment
  during the race takes over the last-place bot car, and when the
  grid is all humans you queue for the next race. The streamer may
  set a join word (e.g. `RACE`) in `SETTINGS.joinWord`.
- **🎁 Small gift** — DRS: +25% speed, rear wing flap opens.
- **🎁 Medium gift** — nitro: +50% speed with a flame trail.
- **🎁 Large gift** — rocket: surge that auto-overtakes the car
  ahead (or stretches the lead). One rocket per cooldown window
  globally; rockets on cooldown wait in queue.
- **❤️ Likes** — every 50 likes from a viewer = +5% speed for their
  driver, batched per viewer; banked if they have no car yet.
- **🔁 Share** — slipstream boost +15% (claims a car if needed).
- **➕ Follow** — pit crew joins your car: +2% permanent pace and
  slower fuel burn this race.
- **Join (room entry)** — prompted to comment to claim a car.

## Input → action table

| Input | Effect | Notes |
|---|---|---|
| Comment (any) | Claims a car | Once per viewer per race; capped grid, rest queue |
| Gift small (1–99) | DRS +25% | Queued FIFO, max 3 active boosts |
| Gift medium (100–499) | Nitro +50% + flame | Queued FIFO |
| Gift large (500+) | Rocket overtake surge | Global cooldown; waits in queue, never drops |
| Like (per 50/viewer) | +5% speed | Batched; banked if car-less |
| Share | Slipstream +15% | Auto-claims a bot car |
| Follow | Pit crew | +2% permanent, fuel drain −20% |
| Join (room entry) | "Comment to claim" prompt | Cosmetic |

All magnitudes are suggested defaults (not stated on the source
page) and editable in `SETTINGS` at the top of `game.js`.

## The race loop

Grid + start lights → lights out → laps tick by with overtakes,
boosts and rockets → leader crosses the line after 3 laps (or the
race timer expires and the furthest car wins) → podium ceremony
with top sponsors and a photo-finish callout when P2 is within
0.5 s → next race, queued drivers first, previous winner on pole
(`gridOrder: 'previous'`, or `'random'`).

Unattended fallback: bot drivers fill every empty seat and the
grid → race → podium loop runs itself (`autoRace: true`; set false
to wait for the streamer's Lights Out button / Space). Streamer
controls: Lights Out, Next Race (ends the race on current order),
Pause. Gifts never trigger the fallback; streamer input pre-empts.

HUD: lap counter, leader, race timer, grid mix, leader fuel and
boost gauges, timing tower with live gaps in seconds, top
sponsors, all-time race wins, pit-radio feed.

## Edge cases

- **Spam** — gift effects queue FIFO with a minimum gap; boost
  charges cap at 3 active per driver, extras queue and carry into
  the next race; rockets are globally rate-limited but never
  dropped. Likes batch per viewer.
- **Paid gifts never drop** — an unjoined gifter auto-claims the
  last-place bot car mid-race; on a full human grid (or during the
  podium) the boost banks and reserves a next-race seat.
- **Empty room** — 8 bot drivers race a full Grand Prix unattended.
- **Photo finish** — P2 within `photoFinishSec` (0.5 s) is decided
  by timing data and announced as a replay callout on the podium.
- **Disconnect / pause** — race clock, boost timers and phase
  timers freeze and resume; wins persist across reloads.

## How to test

```bash
bash tests/run-all.sh 101-grand-prix
```

Or open `http://127.0.0.1:8901/games/101-grand-prix/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/101-grand-prix.json`)

Join prompt, four comments claim cars on the grid, 50 likes load
Ava's like-boost, a small gift opens Liam's DRS, Maya shares for
slipstream, Zoe's medium gift fires nitro, Ethan follows (claims a
car + pit crew), Ava's large gift rockets her past the car ahead,
more likes/gifts/a late claim keep the pack fighting, and the
leader crosses after 3 laps into the podium ceremony for the
screenshot.

## Judgment calls

- **Sabotage**: the prompt lists sabotage as a streamer toggle but
  gives no gift a sabotage job, so rockets are pure help by
  default; `sabotageEnabled: true` makes a rocket also spin the
  car ahead (slows it) — the flip setting for the opposite job.
- **Mid-race claims** take over the last-place bot *with its
  distance*, so a late gifter's boost lands immediately instead of
  starting a lap down; comments on a full human grid queue.
- **Fuel** is a gauge with a mild low-fuel pace penalty; pit crew
  (follow) slows the drain. No pit stops — the prompt's table has
  no refuel input.
- **Seeded pace** (`rngSeed`, mulberry32): same seed = same car
  pace pattern, so the test race finishes deterministically; the
  seed advances across races. `randomizeSeedOnLoad: true` for a
  fresh pattern per stream.
- **Test scale**: base speed 365 units/s (real ~14 for 3–5 min
  races), grid 2.2 s (real 10 s), boost 2.6 s (real 5 s), rocket
  cooldown 2 s (real 10 s), race timer 30 s (real 5 min), podium
  6.5 s (real 15 s) so the harness runs a full 3-lap race to the
  podium; real values are in the settings comments.
- **Music**: no audio files ship (offline rule); the engine synth
  plays lights-out fanfare, boost beeps, lead-change pings and the
  podium anthem.

## Deviation from the prompt

The prompt suggests a stylised 3D circuit in Unity/Godot with a
broadcast chase camera. This build is a **canvas stand-in** native
to 9:16: layered top-down circuit (mow-striped grass, animated
grandstand crowd, pit building, trees, marshal, tyre stacks,
chequered start line and gantry); detailed F1 cars with halo,
helmet/visor or driver photo, multi-element wings, an opening DRS
flap, flame/slipstream trails and boost particles; timing tower
overlays live gaps. The podium ceremony keeps the scene dominant
under a compact card: top-3 drivers in race suits with faces,
caps and medals on the steps, winner lifting the trophy,
champagne spray, confetti and parked cars — no external assets,
fully offline.

## Depth pass (2026-12-15)

Bespoke depth systems on the unchanged race loop, shown on one
compact 48px strip between header and scene (scene height unchanged
at 1531px; header tightened to reclaim the footprint). All depth
words exact-match (case-insensitive) and are intercepted before the
any-comment-claims-a-car path, so a depth word never claims a car by
itself (only a successful ERS/WHEEL benefit claims one); inactive
INTERS/TOW/WHEEL are no-ops with no XP.

- **ERS battery / ERS** — likes (+1 per 10), plain chat (+3, 5s
  per-viewer gate) and ERS pumps (+6, 5s) raise it; gifts
  +6/+10/+14 by tier, shares/follows +5. At 60–99 ERS claims it:
  claimer takes a car and surges +90 units (banked nitro if queued).
  At 100 unspent a thermal runaway: leader −120 units, floored at
  the current lap start; wins/sponsors never taken.
- **SOFT vs HARD tyre vote** — first to 3 distinct, switchable, 45s.
  Soft: pace ×1.10, boost ×0.90, fuel drain ×1.30. Hard: pace
  ×0.96, boost ×1.25, fuel drain ×0.70.
- **RAIN vs INTERS** — 3 distinct RAIN chants (or periodic armed
  rain, 2+ humans racing) vs INTERS ×3 distinct in 8s (+10 charge),
  or it bites: charge −15, whole grid aquaplanes slow for 2s.
- **TOW comeback** — a human car in the bottom two trailing by 120+
  once the leader passes 500: TOW ×3 distinct tows them +180 (never past
  leader−25), once per race, re-armed on each new grid.
- **Golden wheel / WHEEL** — every 5 gifts; claimer takes a car,
  surges +40, and shields the grid from the next runaway/rain bite.
- **Pit Crew XP** — Rookie → Tyre Gunner → Race Engineer →
  Strategist → Team Principal, persisted in localStorage
  (`101-grand-prix-crew`); reset clears it.
