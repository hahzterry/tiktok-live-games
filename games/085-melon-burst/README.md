# Melon Burst — TikTok LIVE Game

Viewers snap rubber bands with their name around a giant
watermelon on a kitchen counter until it bulges, pinches, cracks
and POPS — and the popper's photo fills the screen. No losers:
every band contributor is listed, and a fresh melon rolls on
immediately after the celebration.

## How to play (viewers)

- **💬 Any comment** — +1 rubber band with your name on its tag,
  snapped onto the melon. No join word needed; pin "EVERY COMMENT
  = A RUBBER BAND".
- **❤️ Likes** — each batch of 10 likes adds +1 band credited to
  the most recent liker.
- **🎁 Gifts** — small = +3 bands; medium = +10 bands plus a
  visible squeeze; large = +25 bands and a pressure spike that
  jumps the strain meter.
- **🔁 Share** — +2 bands.
- **➕ Follow** — +5 bands, one of them GOLD ✨.
- **Join** — prompt that any comment adds a band.

## Input → action table

| Input | Effect | Notes |
|---|---|---|
| Comment | 🎗️ +1 named band | 1s per-viewer rate limit |
| Like (per 10) | +1 band | Credited to most recent liker |
| Gift small (1–99) | +3 bands | |
| Gift medium (100–499) | +10 bands + squeeze | |
| Gift large (500+) | +25 bands + pressure spike | |
| Share | +2 bands | 10s per-viewer cooldown |
| Follow | +5 bands, one gold | |
| Join (room entry) | — | "EVERY COMMENT = A BAND" prompt |

All values are suggested defaults (not stated on the source page)
and editable in `SETTINGS` at the top of `game.js`. Bands apply
through one FIFO queue at max ~5 per second, so a burst never
skips the strain build-up and bands always resolve in arrival
order — the band that crosses capacity is the popper, and any
bands queued past the pop roll onto the next melon.

## The round loop

Fresh melon on the counter → bands accumulate, each a coloured
ring with name tags on the most recent five → strain milestones:
**50% bulge, 75% pinch, 90% cracks** (melon deforms, crack lines
appear, tension beeps rise) → the band crossing capacity triggers
the POP: particle burst, the popper's photo and name fill the
screen with the top-5 banders → celebration → new melon, zeroed
counter, queued overflow bands start snapping.

HUD: phase/strain-stage banner, bands vs capacity, strain %,
melon number, last popper, strain progress bar, queue count,
top-5 banders leaderboard and the band feed.

## Depth systems (depth pass)

Depth words are exact-match (case-insensitive) and are intercepted
before the any-comment band, so they never snap a band themselves;
every other comment still bands as usual. One 48px strip under the
header shows juice, vote, hazard/comeback/golden state and the top
Melon Crew rank (scene height unchanged).

- **Juice pressure / SQUEEZE** — chat (+3, 5s per-viewer), likes
  (+1 per 20, cap +10), gifts (+6/+10/+14), share/follow (+5) and
  SQUEEZE pumps (+6, 5s per-viewer) charge the press. At 60–99
  **SQUEEZE** claims +4 bands credited to the claimer (first GOLD),
  queued FIFO — the claim never pops the melon by itself. At 100
  unspent the **bands slip**: up to 4 most recent applied bands
  slide off (at least 1 stays; queued bands safe).
- **TIGHT vs WIDE vote** — first to 3 distinct viewers, switchable,
  45s. TIGHT: every comment snaps +1 extra band. WIDE: like
  batches, share and follow each add +2 extra bands.
- **Ant swarm** — 3 distinct **ANTS** chants (or the periodic
  armed swarm) send ants at the melon; **SHOO** x3 distinct in 8s
  scatters them (+10 juice), otherwise they nibble: juice −15 and
  up to 3 applied bands slip (floor 1).
- **SLICE comeback** — at 50%+ strain with the top bander leading
  the lowest by 5+ bands, **SLICE** x3 distinct queues the trailing
  bander +4 bands (one GOLD), once per melon, re-armed on rollover.
- **Golden seed** — every 5 gifts drops one; first **SEED** claims
  +3 bands (one GOLD) plus a shield vs the next slip/nibble.
- **Melon Crew XP** — Seedling → Band Snapper → Melon Hand →
  Juice Baron → Grand Popper (0/10/25/50/100 XP), persisted in
  localStorage; reset clears it.

## Edge cases

- **Empty room** — an AI "kitchen helper" (🤖) trickles bands in
  after an idle gap so the melon always creeps toward the pop.
- **Spam** — per-viewer comment rate limit, like-batching, band
  application capped at ~5/second with a visible queue.
- **Simultaneous pop** — bands resolve in arrival order; the
  crossing band wins, later bands queue onto the next melon.
- **Disconnect** — celebration timer freezes; melon number, pop
  count, last popper and all-time bander totals persist.
- **Gift during celebration** — its bands queue and apply to the
  next melon. A paid gift always does something.

## Settings

Edit `SETTINGS` at the top of `game.js`: capacity, bands per
comment/like batch/gift tier/share/follow, band application rate,
strain milestone percentages, celebration length, auto-next-melon
on/off, melon skin label (classic/golden/giant), popper prize
text, kitchen-helper trickle.

## How to test

```bash
bash tests/run-all.sh 085-melon-burst
node tests/depth-085.mjs   # depth systems proof + screenshots
```

Or open `http://127.0.0.1:8901/games/085-melon-burst/?sim=1` and
use the simulator panel.

## Test sequence (`tests/sequences/085-melon-burst.json`)

Join prompt, three comment bands, a 10-like band, small gift
(+3), medium gift (+10 with squeeze), large gift (+25 with
pressure spike), share (+2), follow (+5 with gold band) and
three more comments. Bands apply at 5/second in arrival order;
the 36th band — inside the large gift — pops the melon, so the
screenshot shows the popper celebration with top-5 banders.

## Judgment calls

- **Join flow / magnitudes / structure** are not stated on the
  source page; the prompt's suggested defaults are implemented as
  editable settings.
- **Like credit** goes to the most recent liker (per the prompt);
  the like remainder is global, not per-viewer, matching "each
  batch of 10 likes".
- **Pressure spike** is a display jump on the strain meter plus
  the real +25 bands — it never pops the melon by itself; only an
  applied band crossing capacity pops, so the popper is always a
  real band sender.
- **Test scale**: capacity 36 bands (real: 100), celebration 6s
  (real: 10s) so the harness genuinely pops the melon; real values
  are in the settings comments.
- **Music**: no audio files ship (offline rule); the engine synth
  plays band snaps with rising pitch, milestone creaks and a pop
  fanfare.

## Deviation from the prompt

The prompt suggests a close-up 3D deformable melon (Unity/Godot,
instanced torus bands, crack decals, particle burst). This build
is a **CSS stand-in** in the same spirit: a giant gradient
watermelon with stripe overlay on a kitchen counter, tilted
coloured band rings with name tags, scale-based bulge/pinch/
cracking deformation with crack lines, squeeze animation, emoji
particle pop and a full-screen popper card — no external assets,
fully offline.
