# Robot Cleaner — TikTok LIVE Game

A robot vacuum cleans a supermarket floor on its own while the chat sends
it helpers — or jams it with mud, trash rain and socks. Reach 0 dirt to
win the floor; a fresh, dirtier floor spawns.

## How to play (viewers)

- **💬 Comment (any text)** — drops a crumbs spot with your name on the
  floor. One crumbs spot per viewer per 60 s. When the robot (or a helper)
  cleans it, your name pops as "collected".
- **🎁 Gift — small**: alternates between two opposite jobs:
  1st small gift = a **mini robot** with your name, cleaning for 20 s;
  2nd = a **mud splat** (+40 dirt); 3rd = mini robot again, and so on.
- **🎁 Gift — medium**: cycles in order — **mop crew** (sweeps a wide
  band for 15 s) → **trash rain** (trash falls for 8 s, each piece adds
  15 dirt) → **sock jam** (main robot stops for 8 s with a "JAMMED!"
  warning) → mop crew again, and so on.
- **🎁 Gift — large**: a **floor scrubber** — a big machine that clears a
  huge area for 30 s.
- **❤️ Like** — each like = +1 cleaning speed for 0.5 s.
- **Follow** — a sparkle clean burst (15 dirt, nearest the robot).
  **Share** — confetti. **Join** — welcome only.

## Why one tier does two opposite jobs

The source page lists both help gifts (mini robot, mop crew, scrubber)
and sabotage gifts (mud, trash rain, sock) without assigning them to
tiers, so one tier has to carry both sides — the batch-1 pattern from
Gold Magnet (007), where a medium gift alternates lightning / jail.
Alternating (small) and cycling (medium) keeps both jobs firing instead
of one side starving, and the feed always names which job just fired, so
the chat can see the alternation.

## Sock jam scope

A sock jam stops **only the main robot**. Mini robots, the mop crew and
the floor scrubber keep working through it — so a jam during a scrubber
run barely slows the floor down. The jam timer shows at the top.

## Floors, win, empty room

- Dirt counter runs to 0 → win screen (floor time, top 3 helpers, top 3
  saboteurs), then a fresh floor spawns 25% dirtier.
- Trash rain at 0 dirt: the win waits until the rain ends, then re-checks
  — a last-second trash piece can steal the win.
- Empty room: the robot cleans on its own at its base rate, so dirt
  always falls and a floor always finishes.
- Disconnect freezes cleaning; dirt persists 5 minutes across reloads.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: starting dirt and
per-floor scaling, base cleaning rate, like → speed value, gift-tier
mapping and durations, mud/trash dirt values, sock jam duration,
crumbs-spot cooldown, mute (`TikLive.audio.setMuted(true)` from the
`?sim=1` panel).

## How to test

```bash
bash tests/run-all.sh 011-robot-cleaner
```

Or open `http://127.0.0.1:8901/games/011-robot-cleaner/?sim=1` and use the
simulator panel.

**Win path:** `?dirt=N` overrides the starting dirt in units at boot.
Verify manually: open `.../games/011-robot-cleaner/?dirt=30&sim=1`, run
the demo sequence, and watch dirt hit 0, the win screen, and the next
floor spawning dirtier.

## Test sequence (`tests/sequences/011-robot-cleaner.json`)

Covers: join, first comment (named crumbs spot), likes (speed boost),
two small gifts (mini robot, then mud — the alternation), three medium
gifts (mop crew, trash rain, sock jam — the full cycle), a large gift
(floor scrubber), share, follow (sparkle burst), and a second viewer's
comment. The harness asserts game state changes after the sequence.

## Depth pass (chat commands + systems)

Discoverable in the brown depth strip under the dirt bar (chips + command
line). Normal comments still drop crumbs; the two commands below are
intercepted and drop none.

- **⚡ Battery + DOCK vote** — Robo drains battery while cleaning
  (5.5%/s on dirt, 2.5%/s travelling; likes trickle-charge +0.02 each).
  At ≤35% the low-battery callout opens **DOCK** votes: 3 distinct
  viewers typing `DOCK` send Robo to the ⚡ dock pad (bottom-right),
  3.5 s charge, then **TURBO x1.6 cleaning for 12 s**. Ignore it and
  battery hits 0: forced dock, 7 s charge, no turbo — an empty room
  still finishes the floor. Early DOCK votes (battery >35%) are refused
  with the current %.
- **🎯 AIM zones** — `AIM LEFT` / `AIM CENTER` / `AIM RIGHT` steers
  Robo to dirt in that third of the floor for 15 s (dashed zone band +
  named pill on the canvas; 8 s per-viewer cooldown). Bare `AIM`
  explains itself in the feed.
- **🌟 Golden dirt / 🍇 stain tool-match** — one golden spot (30 dirt)
  is carved into every floor ≥200 dirt and respawns ~45 s after being
  cleaned (not under 15% dirt left). Vacuums/minis clean it at x2.5;
  finishing it pays **+25 battery** and helper credit. Mud gifts are
  now grape-jam **stains**: vacuum/mini only x0.25 on them, mop crew
  x3, scrubber x2 — call the mop, don't let Robo grind.
- **⚔️ Tug-of-war** — helper credit (mini/mop/scrubber/follow cleaning,
  mop+scrubber now credit their gifter) vs saboteur credit (stains)
  as a live % chip; top helper is **Clean Captain**, top saboteur
  **Dirt Baron** (both named on the win screen with the final tug %).
  At ≥65% share (60+ total credit) momentum kicks in: clean side
  +20% Robo rate, dirt side +25% stain/trash dirt.
- **🔥 Chain → SHINE RUSH** — finishing spots within 6 s of each other
  chains (chip shows `chain n/5`); x5 triggers **SHINE RUSH**: all
  cleaning x2 for 10 s. Mud/trash/sock sabotage breaks the chain.

Proof: `node tests/depth-011.mjs` (20 checks: idle/strip placement,
AIM + cooldown + crumbs intact, stain/tug/multipliers, battery drain →
DOCK x3 → charge → turbo, chain x5 → rush on a `?dirt=140` floor,
flood, 0 pageerrors; screenshots `tests/screenshots/depth/011-*.png`
incl. phone 390x844).
