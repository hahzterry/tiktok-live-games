# Paint Me! — TikTok LIVE Game

A charming street corner where Maya the painter paints viewer portraits
live, stroke by stroke, from their profile photos — then pegs each
finished portrait on the gallery washing line. No competition, no
win/lose: an endless session with a portraits-painted counter and an
optional session goal.

## How to play (viewers)

- **Comment (any text)** — joins the portrait line with your profile
  photo. Commenting is joining; no keyword. First comment takes a slot;
  repeat comments from the same viewer fold into their slot as a ×N
  count (one slot per viewer by default, `SETTINGS.allowRejoin`).
- **🎁 Gift (any)** — jumps the gifter to the **front** of the line and
  the portrait gets a **gold frame** (`SETTINGS.goldFrameEnabled`).
- **❤️ Like** — applause energy: the brush paints faster. No queue effect.
- **Follow** — joins the line with a "NEW FOLLOWER" badge.
  **Share** — joins the line with a "SHARED" badge.
  **Join** — welcome only.

## The loop

Comment → viewer joins the line (queue shown as photo circles along the
bottom edge) → Maya takes the next sitter → portrait is painted live
stroke by stroke on the easel → finished portrait is pinned on the
gallery line across the upper third → next sitter. One portrait takes
30s of animated painting by default; if the line grows past 8 people,
timelapse mode kicks in (3× faster) so the line keeps moving.

## The painting (deviation, documented)

The prompt says portraits are "painted live from their profile photo".
A true generative painting is not possible offline, so the painting is
a stylised progressive reveal, exactly like the batch-2 Dance Stage
deviation (CSS stand-in for video): the photo is rendered through a
canvas posterize / watercolour-style filter and uncovered brush-stroke
by brush-stroke under a moving brush mask, with brush-stroke sounds
synced to the painting. A photo that fails to load (or is missing —
in tests `photoUrl` is `''`) falls back to a painted silhouette in the
viewer's colour, and the queue never breaks.

## Queue, gallery, goal

- One slot per viewer; extras collapse into a count badge.
- Queue hard cap 40 (`SETTINGS.queueLimit`); extras past it are counted,
  never dropped silently.
- Gallery holds 12 portraits (`SETTINGS.galleryCapacity`); the oldest
  fades away when full.
- Session goal default 20 portraits (`SETTINGS.sessionGoal`, 0 = no
  goal): celebration overlay + fanfare when reached.
- Empty room: after 5s idle Maya paints one sample portrait, and the
  "comment to get your portrait painted" prompt stays up.
- Disconnect: the painter freezes and the queue persists (engine
  replays held events on reconnect); a short reconnect loses nothing.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: paint duration,
timelapse threshold/speed, queue limit and re-join rules, gift
threshold + gold-frame toggle, session goal, gallery capacity,
like → applause rate, goal celebration length, sample-portrait delay.

## How to test

```bash
bash tests/run-all.sh 023-paint-me
```

Or open `http://127.0.0.1:8901/games/023-paint-me/?sim=1`
and use the simulator panel.

## Test sequence (`tests/sequences/023-paint-me.json`)

Covers: join, comments joining the line (including a repeat comment
from the same viewer folding into one slot), 30 rapid comments (10
distinct viewers + repeats, no duplication), likes (applause), a small
/ medium / large gift (each jumps the queue with a gold frame), share
(shared badge), follow (follower badge), and comments with empty
`photoUrl` (silhouette fallback path).

## Judgment calls (decided for this build)

- Portrait duration 30s (suggested 30–60s); timelapse 3× past 8 in line.
- One slot per viewer by default; re-join (move to back) is off, exposed
  as `SETTINGS.allowRejoin` — flip it to `true` and a repeat comment
  moves the viewer to the back of the line instead of folding into a count.
- Gift = front of line + gold frame for any gift size.
- Sample portrait is painted once per empty room and does not count
  toward the session goal.

## Depth pass (chat systems)

Exact-word commands (case-insensitive; anything else is a normal join):

- **SUNSET / NEON / PASTEL** — vote the palette of the *next* portrait.
  The leading style tints the canvas (sunset wash / neon glow / pastel
  veil), shows on the easel badge and the gallery card; votes reset when
  that portrait starts. Voters +2 XP.
- **SPLASH** — the palette charges from joins (+4), gifts (+18) and
  applause likes (+1 per 10). At 70+ SPLASH throws paint at the easel:
  instant +15% progress and +20 applause. Let it hit 100 unspent and it
  **SPILLs**: charge lost, applause halved.
- **MIX** — every 10 new sitters unlock a pot of rare pigment. MIX arms
  it: the next portrait gets a rainbow pigment frame (+15 applause).
- **UMBRELLA** — at 6+ in line a rain cloud gathers over the easel for
  45s. Three distinct UMBRELLA comments save the portrait (+15
  applause); if it rains, the portrait smudges (-15%) and applause
  washes to 0.
- **HERE** — patience comeback: a viewer buried at spot #4 or deeper in
  line waves and moves 2 spots up, once per sitting.
- **Muse XP ranks** — helping earns XP (join 1, vote/follow/share 2,
  HERE 3, umbrella 5, painted 5, SPLASH 10, MIX 15, gifts 5/10/20):
  Doodler → Colour Mixer (10) → Palette Pal (25) → Gallery Regular (50)
  → Master Muse (100). Top muse shows in the depth strip.

The depth strip is one 42px row inside the fixed 240px header; the
bottom CTA rotates to the most urgent command. Proof:
`node tests/depth-023.mjs` (22 checks, screenshots in
`tests/screenshots/depth/023-*.png`).
