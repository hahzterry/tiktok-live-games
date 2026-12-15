# Silent Ward — TikTok LIVE Game

A horror asylum escape: the party flees room by room toward the
exit while the chat's gifts are the masked killer's tools — he
whispers, appears behind you, attacks, or hunts. Clear every room
to escape; lose all your hits and he catches you.

## How to play (viewers)

- **💬 Comment `ESCAPE` or `RUN`** — join the escape party; your
  avatar follows the player through the rooms. `RUN` during a hunt
  also adds escape energy.
- **💬 Comment `LEFT` / `RIGHT`** — vote for the next door. Votes
  can be cast while crossing the room; at the fork, 3 votes for one
  side locks the door. One vote per viewer per room, changeable.
  The safe door has light beneath it (clue can be turned off). The
  wrong door is an ambush: −1 hit, then you shove through.
- **🎁 Gifts summon the killer** — your name is flashed with the
  event you triggered. Small = whisper + lights flicker (no
  damage). Medium = he appears behind the party (−25 nerve; nerve
  at 0 costs a hit). Large = attack (−1 hit). Biggest gifts
  (≥2,000 coins) = hunt mode: he chases, and likes + `RUN` comments
  must reach the energy target before the hunt timer ends or it
  costs a hit.
- **❤️ Likes** — escape progress: every 100 likes unlocks the next
  door sooner (+50 room progress). Likes also feed hunt energy.
- **🔁 Share** — flashlight flicker reveals the killer's position
  and the exact threat level.
- **➕ Follow** — a survivor joins with a lantern: wider light beam,
  faster nerve recovery.
- **Join (room entry)** — prompted to type `ESCAPE`; the first
  arrival starts the run.

The streamer plays the escaper too: click a door or press
`←`/`→` to overrule the vote instantly, `Space` (or the Run
button) to sprint — progress while walking, energy during a hunt.

## Input → action table

| Input | Effect | Notes |
|---|---|---|
| Comment `ESCAPE` / `RUN` | Join escape party | `RUN` also +30 hunt energy in a hunt |
| Comment `LEFT` / `RIGHT` | Vote for the door | 3 votes locks; majority opens |
| Comment (other) | Whispered encouragement | Feed only, cooldown |
| Gift small (1–99) | Killer whispers | Flicker, no damage, queued |
| Gift medium (100–499) | Killer appears behind you | −25 nerve, jump scare (toggleable) |
| Gift large (500–1,999) | Killer attacks | −1 hit |
| Gift largest (2,000+) | Hunt mode chase | Energy target or −1 hit; global cooldown |
| Like (per 100) | Escape progress | +50 room progress; hunt energy |
| Share | Flashlight flicker | Reveals killer + threat for 2.5s |
| Follow | Survivor + lantern | Wider beam, nerve regen up |
| Join (room entry) | Starts the run | "Type ESCAPE" prompt |

All mappings/magnitudes are suggested defaults (not stated on the
source page) and editable in `SETTINGS` at the top of `game.js`.

## The run loop

Enter a room → cross it while the killer stalks (gift events fire
from a FIFO queue) → fork: vote `LEFT`/`RIGHT` → next room, darker
than the last → final room's door is the exit. Escape and caught
screens show rooms cleared, top summoners and top helpers, then
the next run begins; queued killer events carry over. Each room is
darker (overlay deepens) and the threat baseline rises.

Unattended fallback: the run auto-starts after an intro delay, rooms
cross on their own, and if nobody votes the auto-door fallback opens
the majority door (tie/no votes: `autoDoorSide`) after
`autoDoorMs` — set it to 0 to disable and wait for the streamer.
Gifts never trigger the fallback; streamer clicks/keys always
pre-empt it.

HUD: room number, hits as hearts, phase, party size and avatars,
escape progress bar with nerve, killer threat bar (hunt energy
during a hunt), door vote counts with leading-door highlight,
summoner name flashes, top summoners, top helpers, ward feed.

Streamer controls are `SETTINGS`: rooms per run, walk/vote/hunt
timers, join and vote keywords, door clue on/off, hits-to-catch,
nerve damage, hunt coin threshold/duration/cooldown/energy,
like→progress rate, jump-scare on/off.

## Edge cases

- **Spam** — killer events queue FIFO with a minimum gap and a hunt
  cooldown (a hunt gift on cooldown waits in queue while later
  events fire — paid gifts never drop); likes are batched; votes
  are one per viewer per room.
- **Empty room** — the run auto-starts, rooms clear on the walk
  timer, the auto-door fallback resolves forks, and the killer
  still stalks at a baseline threat.
- **Caught mid-hunt / at the exit** — hit checks run on every
  damage source, including a wrong final door.
- **Disconnect** — room, fork, hunt and ceremony timers freeze and
  resume; escape/caught history persists.

## How to test

```bash
bash tests/run-all.sh 100-silent-ward
```

Or open `http://127.0.0.1:8901/games/100-silent-ward/?sim=1` and
use the simulator panel.

## Test sequence (`tests/sequences/100-silent-ward.json`)

Join starts the run, 100 likes rush room 1, `ESCAPE`/`RUN` form
the party, a small gift whispers, `LEFT` votes clear rooms 1–2, a
medium gift makes him appear, a share reveals him, a large gift
attacks (−1 hit), a follow adds a lantern survivor, a 2,500-coin
gift starts the hunt, `RIGHT` votes clear rooms 3–4 while likes +
`RUN` comments outrun the hunt, the escape ceremony plays, a queued
whisper carries into run 2, and the screenshot shows the next run
at its first fork.

## Judgment calls

- **Vote + streamer hybrid**: the prompt offers streamer-played or
  party votes; both are live — chat votes, streamer click/keys
  pre-empt, auto-door fallback keeps OBS moving.
- **Door clue**: light under the safe door makes the fork a skill
  read instead of a coin flip; `showDoorClue: false` makes it blind.
  A wrong door costs a hit but still progresses (no stall/retry).
- **Hunt tier**: the engine has three gift tiers; the prompt's
  "largest tier" is a coin threshold (`huntCoinsThreshold: 2000`)
  above large. Hunt survival is an energy target (likes + `RUN`)
  rather than a movement check.
- **Nerve**: medium gifts damage nerve, not hits directly; nerve
  empties into a hit and regenerates, faster with lanterns.
- **Seeded safe doors** (`rngSeed`, mulberry32): same seed = same
  door pattern, so the test sequence votes correctly
  deterministically; the seed advances across runs.
  `randomizeSeedOnLoad: true` gives a fresh pattern per stream.
- **Test scale**: room walk 1.15s (real: 30s), auto-door 2.6s
  (real: 10s), hunt 3s (real: 10s) with 8s cooldown (real: 30s),
  ceremony 3.2s (real: 15s) so the harness genuinely escapes all
  4 rooms and starts the next run; real values are in the settings
  comments.
- **Music**: no audio files ship (offline rule); the engine synth
  plays whispers, appearance thuds, hunt stings and the escape
  fanfare.

## Deviation from the prompt

The prompt suggests a 3D asylum in Unity/Godot with a flashlight
beam and glimpsed killer. This build is a **CSS stand-in** native
to 9:16: peeling-wall room, flickering ceiling light, two fork
doors with a light clue, flashlight beam cone, survivor avatars
following the player, a masked-killer figure that whispers,
appears, lunges and hunts, red hunt vignette and a pulsing threat
meter — no external assets, fully offline.

## Depth pass (2026-12-15)

Bespoke depth systems on the unchanged escape loop, shown on one
48px strip between header and scene (scene height unchanged at
898px; header tightened to reclaim the footprint). All depth words
are exact-match (case-insensitive) and intercepted before the
ESCAPE/RUN join and LEFT/RIGHT vote paths, so a depth word never
joins or votes by itself; inactive RELIGHT/BREATHE/KEY are no-ops
with no XP. This game has no read-aloud/speech, so no depth word
is ever spoken.

- **Candlelight / CANDLE** — likes (+1 per 10), plain chat (+3,
  5s per-viewer gate) and CANDLE pumps (+6, 5s) raise it; gifts
  +6/+10/+14 by killer kind, shares/follows +5. At 60–99 CANDLE
  claims it: nerve +30, threat spike cleared, +15 room progress
  while walking (+20 hunt energy in a hunt), claimer joins the
  party. At 100 unspent a **blackout**: nerve −20 (floored at
  10), room progress halved, threat spike +25 — hits and cleared
  rooms are never taken.
- **SNEAK vs SPRINT vote** — first to 3 distinct, switchable,
  45s. SNEAK: walk ×0.75, nerve regen ×2, appear damage 25→12.
  SPRINT: walk ×1.4, nerve regen ×0.5, appear damage 30, RUN
  hunt energy 30→45.
- **DARKNESS hazard** — 3 distinct viewers chanting DARKNESS (or
  the periodic armed darkness, party 3+, ~50s) vs **RELIGHT** ×3
  distinct in 8s (+10 candlelight), or it bites: nerve −15
  (floored at 10), candlelight −15, progress halved.
- **BREATHE comeback** — at 1 hit left, BREATHE ×3 distinct
  restores +1 hit and +40 nerve (+20 hunt energy); once per run,
  re-armed at each run start.
- **Golden KEY** — every 5 gifts a golden key drops; KEY claims
  it: shield vs the next blackout/darkness bite, nerve +20,
  killer revealed 2.5s, claimer joins the party.
- **Ward Crew XP** — Survivor / Lantern Bearer / Ward Runner /
  Night Guide / Dawn Walker ranks (0/10/25/50/100 XP), persisted
  in localStorage (`100-silent-ward-crew`); reset clears them.
  Depth state is exposed in `__tiklive.state()`.

Proof: `node tests/depth-100.mjs` (43 checks: idle/geometry,
inactive words, normal flow, tactic deltas, 59/60/99/100
boundaries with nerve floor, hazard counter/cooldown/expiry,
golden shield, comeback + re-arm, XP persistence, flood, 0
pageerrors) plus the harness sequence; screenshots
`tests/screenshots/depth/100-{idle,busy,phone}.png` vision-read.
Weak spots: candlelight has no decay; RELIGHT's +10 can itself
trip a blackout near 100; periodic darkness is armed, not waited
out in the proof; engine MVP/skip-line cards transiently cover
the scene in gift floods (pre-existing, strip stays clear).
