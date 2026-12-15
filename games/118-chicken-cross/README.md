# 118 Chicken Cross

A voxel road-crossing runner: the chicken hops lane by lane across
grass, roads with cars, rivers with logs and train tracks. Help gifts
make it fly forward; sabotage gifts send a car with the gifter's name
at it. Flattened, drowned or eagle-snatched ends the run with a recap;
reaching the far side is celebrated; either way a new chicken spawns.
Best distance, finishes and helper/saboteur boards persist.

## How viewers play
- **Gift mapping (default, `giftMode: 'cheapSabotage'`):** small gifts
  are sabotage — a named car speeds at the chicken's lane; medium
  gifts fly it forward 2 lanes, large 3 lanes, and 2000+ coins is a
  golden mega-flight of 5 lanes. Flip `giftMode` to `'cheapHelp'` to
  invert it: small helps (+2), medium/large send cars (large faster),
  2000+ sends a two-car wave. Which gifts help vs sabotage is not
  stated on the source page — this is the documented default.
- Any gift registers the gifter on the contributor strip (🪽 helper /
  🚗 saboteur, name + avatar). Concurrent named cars cap at 3; overflow
  queues FIFO and flights/hops queue too — paid gifts never drop, and
  queues carry into the next run.
- **Likes:** every 100 likes = one free forward hop (it waits for a log
  rather than drowning the chicken). **Share** = one free hop.
  **Follow** = a heart above the chicken. **Comment `go`** = cheer
  feather burst; other comments show in chat. **Join** = welcome.
- Rivers always have logs (never a zero-log river); riding a log drifts
  the chicken, and a help flight's wings carry over a logless river
  landing. Idle too long (12 s without progress) and the eagle swoops.
- **Streamer:** ↑/Space hop, ←/→ sidestep, ↓ step back, buttons, and an
  autopilot toggle. Unattended fallback: autopilot hops, waits for
  survivable gaps/logs and emergency-dodges named cars so an OBS
  source never stalls; streamer input always pre-empts (pausing
  autopilot 6 s) and gifts never trigger the fallback.

## Judgment calls / defaults
- No join keyword is stated, so there is no sign-up: gifts are the
  participation, `go` is the cheer keyword.
- The prompt's run is endless with distance as the score. A test-scale
  far-side finish (`goalLanes: 22`) gives the harness a genuine ending
  (victory ceremony, then a new chicken); set `goalLanes: 0` for the
  real endless mode, where `milestones` (real: 10/25/50) celebrate
  instead. Other test-shortened values, real ones in SETTINGS
  comments: ceremony 4.5 s (real 5 s), milestone at 10.
- Sabotage cars spawn on the chicken's current lane even on grass, so
  the threat is always real and always dodgeable by hopping; a
  one-lane dodge inside 1.6 columns counts as a near miss.
- Traffic speeds up slightly with distance (`difficultyRampPerLane`);
  trains telegraph with blinking crossing lights.

## Deviation
Prompt recommends Unity/Godot 3D voxel with an isometric follow cam.
This is a canvas stand-in: a character chicken (comb, scarf, flapping
wings, panic/squawk reactions, X-eye death with circling stars) hopping
dressed lane bands — checker grass with trees/flowers/rocks, speckled
asphalt with curbs, rivers with foam/lily pads/reeds and bark-ringed
logs, gravel tracks with crossing signals and a detailed train —
detailed cars with drivers, headlight beams and spinning wheels (named
sabotage cars get warning stripes and a name plate), hedge borders,
feather/exhaust/steam particles, a follow camera scrolling lane by
lane, engine synth audio only (hop bawks, horns, fanfare, sad
trombone), fully offline.

## Test
`bash tests/run-all.sh 118-chicken-cross` — sequence joins, cheers,
like-hops, follows, shares, a small sabotage car, medium/large help
flights and a 2500-coin golden flight, and the chicken reaches the
far side for the victory ceremony (or gets flattened trying).

## Depth pass (chat systems)
- **🐔 CLUCK charge:** CLUCK pumps (+6), go-cheers/chat (+3), gifts
  (+6/+10/+14 by tier), likes (+1 per 10), follows/shares (+5) raise it.
  At 60–99 CLUCK claims a queued +2-lane helper flight (carries over
  runs) and resets the eagle clock; at 100 unspent a FEATHER FRENZY
  knocks the chicken back 2 lanes floored at its last 5-lane checkpoint
  (never ends the run, queued paid flights/cars/hops safe).
- **💨 DASH / 🐢 CREEP pace vote** (first to 3, 45s): dash = autopilot
  hops faster, traffic x1.25, eagle sooner; creep = hops slower,
  traffic x0.75, eagle later.
- **🚗 RUSH HOUR hazard:** RUSH x3 (or periodic) makes traffic x1.5 vs
  HONK x3 in 8s (+10 charge, free hop) or it bites (charge −15,
  knockback 1 checkpoint-floored).
- **🚀 BOOST x3 comeback:** opens once per run when sabotage gifts this
  run reach 2 and outnumber help gifts; queues a +3-lane rescue flight,
  re-armed each run.
- **🌽 Golden CORN** every 5 gifts: CORN claims a +1-lane flight plus a
  shield vs the next feather frenzy / rush-hour bite.
- **🏆 Crossing Crew XP ranks** (Hatchling → Golden Hen) persisted in
  localStorage, shown in the one 48px depth strip. Depth words
  exact-match before go-cheer parsing and none is `go`, so a depth word
  never cheers.
- Proof: `node tests/depth-118.mjs` (47 checks), screenshots
  `tests/screenshots/depth/118-*.png`. Scene height unchanged 1453px.
