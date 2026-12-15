# Bead Charms — TikTok LIVE Game

A cosy fuse-bead studio: each viewer's profile photo (or initial)
is built bead by bead on a 16×16 pegboard, "ironed" with a shine
sweep, and hung in a gallery strip. No win or loss — a calm,
continuous queue. When the gallery reaches its target count the
session-complete celebration plays and a fresh gallery wall starts.

## How to play (viewers)

- **💬 Comment `me`** — join the free charm queue (exact keyword
  from the source page, case-insensitive). One entry per viewer;
  repeat `me` while queued gets a "you're in line" acknowledgement.
- **➕ Follow** — join the free queue, same as `me`.
- **🔁 Share** — join the free queue and move one place up
  (suggested default, `shareMoveUp`).
- **❤️ Likes** — batched; each batch places extra beads instantly,
  so the current charm visibly speeds up.
- **🎁 Gifts** — queue-jump with a shape (table below), labelled
  with the gifter's name so the queue feels fair. Gifting while
  your own charm is on the pegboard upgrades its shape live.
- **Join** — a small welcome bead pops; no queue effect.


## Depth pass (bespoke studio systems)

- **✨ Sparkle / `TWEEZE`** — chat, likes, gifts, shares and follows charge
  the sparkle (glitter dust); `TWEEZE` under 60 taps the tweezers
  (+6 sparkle, 5s per-viewer). At **60-99** `TWEEZE` is a tweezer flurry:
  **+24 beads placed, the current charm glittered, +15 supporter points**
  for the claimer. At **100 unspent** the bead jar spills: **-16 placed
  beads** scatter off the pegboard.
- **🗳️ `PASTEL` vs `NEON` vote** — first to 3 distinct voters (switchable)
  sets the bead finish for 45s: PASTEL = every like charges sparkle
  double; NEON = every gift charges +5 bonus sparkle and +5 supporter
  points.
- **🐾 Studio-cat paw vs `SHOO` x3** — the cat lifts a paw over the
  pegboard periodically (or chat-spotted with `PAW` once 3+ bead crew
  stand); 3 distinct `SHOO` in 8s shoos it down (+10 sparkle), otherwise
  it bats the board: **-20 placed beads** and the top supporter is
  knocked **-10 points**.
- **🧵 `THREAD` x3 comeback** — once 4+ viewers wait in the queue, `THREAD`
  x3 threads the back-of-the-line viewer to the front of the queue
  (+20 supporter points), once per gallery session.
- **🏆 Golden bead / `BEAD`** — every 5th gift raises a golden bead; first
  `BEAD` claims it: front of the queue with a ⭐ star charm (or a glittered
  charm if already on the pegboard), +20 supporter points, and a shield
  against the next bead spill or cat paw.
- **🏆 Bead Crew ranks** — XP for charging, voting, flurrying, shooing,
  threading, claiming and gifting (Bead Sorter → Pegboard Hand → Tweezer
  Pro → Glitter Artist → Charm Master), persisted in localStorage across
  gallery sessions and reloads.

All depth words are exact-match only (they never collide with `me`) and
are no-ops during the gallery-complete celebration. One compact 48px
strip under the header shows sparkle, vote, paw/thread/bead context and
the top crew member; the scene height is unchanged (890px).
Proof: `node tests/depth-064.mjs`, screenshots
`tests/screenshots/depth/064-*.png`.

## Input → action table

Gift→shape mapping is not stated on the source page beyond "gifts
jump the queue for hearts, stars, glitter and rainbow beads" —
this is the suggested mapping, editable in settings.

| Input | Effect |
|---|---|
| Comment `me` | Join free queue (round charm) |
| Follow | Join free queue |
| Share | Join free queue, move 1 place up |
| Like | Batched: extra beads placed (0.3/like, cap 40/bucket) |
| Gift small (1–99) | Queue-jump to next, ❤️ heart shape |
| Gift medium (100–499) | Queue-jump, ⭐ star shape + sparkle burst |
| Gift large (500+) | Queue-jump, 🌈 rainbow glitter beads + showcase banner |
| Join | Welcome bead pop (cosmetic) |

Shapes visibly change the bead pattern: heart/star masks clip the
grid, each shape has its own border-bead colour, rainbow charms
get rainbow rings, a rainbow border and glitter sparkles.

## The studio loop

Next viewer → reference photo/initial shown beside the pegboard →
beads placed one by one with a faint preview of what's coming →
progress ring + bead count → ironing shine sweep → charm hangs in
the gallery strip (mini bead rendering with name label) → next
viewer. If the queue is empty the studio makes a decorative charm
(streamer flower, studio cat, …) so the table is never idle; when
a real viewer joins, the decorative charm is parked in the queue
and resumes later. Gallery target reached → session-complete
overlay naming every finished charm → new gallery wall.

## Photo sampling + fallback

If the event carries a `photoUrl`, the image is loaded with
`crossOrigin="anonymous"` and pixelated into the bead grid
(border beads keep the shape colour). Any failure — CORS, 404,
tainted canvas — is caught silently and the charm keeps the
initial-letter bead pattern. No console errors either way.

## Edge cases

- **Spam** — one queue entry per viewer; likes batched through the
  engine like meter; gift effects queued in arrival order (two
  queue-jumps resolve front-most = latest arrival at the front;
  see judgment calls).
- **Empty room** — decorative auto charms keep the pegboard moving.
- **Disconnect** — placement freezes; queue + gallery persist via
  the engine store and restore on reload.
- **Avatar failure** — initial in a coloured bead pattern (above).

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: join keyword, grid size,
bead pace, like speed-up ratio/cap, share move-up, gift→shape
mapping, gallery target, ironing/session/showcase durations,
repeat-entry rule, decorative charm list.

## How to test

```bash
bash tests/run-all.sh 064-bead-charms
```

Or open `http://127.0.0.1:8901/games/064-bead-charms/?sim=1`.

## Test sequence (`tests/sequences/064-bead-charms.json`)

Join (welcome bead), `me` joins (one with a data-URI photo that
gets pixel-sampled into beads), follow join, share join with
move-up, repeat `me` acknowledgement, like batches speeding bead
placement, small/medium/large gifts queue-jumping with heart /
star / rainbow shapes, a plain comment, more joins and likes.
The sequence finishes 3 viewer charms inside the harness window,
so the screenshot shows the gallery-complete celebration.

## Judgment calls

- **Test-friendly scale**: beads place at 4 per 50ms tick and the
  gallery target is 3, so the harness genuinely finishes charms
  and completes a session. Real-stream values are in settings
  comments (1 bead/~600ms ≈ 2–4 min per charm; gallery target 20).
- **Queue-jump order**: a jump gift goes to the very front (next
  charm), so simultaneous jumps resolve latest-first rather than
  gift-value order; the displaced queue simply resumes after.
  The charm currently on the pegboard is never interrupted.
- **Share move-up** applies on join (suggested +1 place).
- **Music**: no audio files ship (offline rule); the engine synth
  plays soft bead pops, a chime on ironing and a fanfare at
  gallery completion. A streamer track can play under the source.

## Deviation from the prompt

The prompt suggests a 2.5D/Three.js studio with a wooden table and
bead dishes. This build is a **canvas stand-in**: a framed wooden
pegboard with glossy fuse-bead rendering (shadow, hole + highlight
per bead, next-bead pulse ring, a sliding iron with steam during
ironing) inside a hand-drawn cosy studio — bunting, fairy lights,
hanging bead charms, bead jars and bowls — with the bead-artist
host, a studio cat, the current viewer and the queue as animated
characters holding their shape signs. No external assets, works
fully offline.
