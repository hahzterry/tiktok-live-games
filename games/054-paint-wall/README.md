# Paint Wall — TikTok LIVE Game

A graffiti wall at dusk where the street artist sprays every
gifter's name on the brick — tag, bubble, 3D gold or neon, by gift
value. Commenters wait in the paint queue; gifts jump it. When the
wall fills, there's a photo-moment showcase, the top gifter is
crowned, and a fresh wall fades in. No lose condition.

## How to play (viewers)

| Input | Effect |
|---|---|
| 💬 Comment (any) | Joins the "waiting to be painted" queue; queued names paint one per interval in order (8s per-viewer cooldown, deduped against queue + wall) |
| 🎁 Small gift (1–99 coins) | Name sprayed immediately as a quick italic **tag** |
| 🎁 Medium gift (100–499) | Name sprayed in **bubble letters** |
| 🎁 Large gift (500–1,999) | Name sprayed in **3D gold** + profile-photo sticker |
| 🎁 Very large gift (2,000+) | Name sprayed in glowing **neon** + photo sticker; artist bows, crowd cheers |
| ❤️ Likes | Every 100 likes adds a decorative splatter to the wall (no name) |
| 🔁 Share | Sharer's name paints next in a bright **highlight** colour |
| ➕ Follow | New follower's name paints with a ⭐ **star** badge |
| 🚪 Join (room entry) | A paint can appears at the wall base (cosmetic) |

Gift/share/follow paintings run through a FIFO queue (700 ms gap)
so a gift flood paints in arrival order without freezing; a gifter
who was waiting in the comment queue leaves it and paints now.

## The loop

Painting is continuous. Every `milestoneEvery` names the artist
adds a mural centrepiece. When the wall reaches `wallCapacity`
names: 6 s showcase (flash/confetti, photo moment), the wall's top
gifter by coins is crowned with the golden crown tag, then a fresh
wall starts (wall number +1, gifters reset). Paintings that arrive
during the showcase are held and paint first on the new wall, in
arrival order, ahead of queued commenters.

## Depth pass (2026-12-15)

One compact 48px strip under the header (scene unchanged at 1014px).
All depth words are exact-match chat commands, no-op while showcasing;
normal queue/gift/share/follow flow is unchanged.

| Input | Effect |
|---|---|
| 🫨 `SHAKE` | Can **pressure** charges from comments/likes/gifts/shares/follows. Under 60: +6 pressure and joins the queue (5s per-viewer). At 60–99: burst — front queued name sprays up in **bubble letters** + 2 splatters (own bubble piece if queue empty). At 100 unspent the can **bursts** and the latest piece drips down a style tier |
| ✨ `GLOW` / 👥 `CREW` | Vibe vote, first to 3, switchable, 45s. GLOW: gift styles upgrade one tier. CREW: share/follow also paints the front queued viewer in bubble |
| 🌧️ `RAIN` / 🛡️ `TARP` | Rain shower (periodic, or summoned once 3+ pieces are up, 20s cooldown): `TARP` x3 distinct viewers in 8s saves the wall (+10 pressure), else the rain washes the latest piece off and clears splatters |
| 🚀 `BOOST` | Comeback when the queue backs up to 4+: `BOOST` x3 distinct paints the front 3 queued names in bubble now, once per wall |
| 👑 `CROWN` | Every 5 gifts drops a **golden can**: first `CROWN` claims a gold piece + shield vs the next burst/wash penalty |
| 🏆 Street Crew | XP for comments/gifts/votes/tarps/boosts/shakes/crowns; ranks Rookie → Tagger → Writer → Piece Master → Wall King, persisted in localStorage across walls/reloads |

Proof: `node tests/depth-054.mjs` 41/41, harness PASS, screenshots
`tests/screenshots/depth/054-*.png` (1080x1920 + phone 390x844).
Weak spots: engine legend/MVP/prompt/recap overlays sit over the scene
(pre-existing), pressure has no decay, periodic rain is armed but not
waited out in the proof, BOOST stays open if the queue drains on its own.

## Edge cases

- **Spam** — gift FIFO with a visible queue; comments deduped and
  rate-limited per viewer.
- **Empty room** — the artist idles on the scaffold spraying, house
  doodles (marked 🤖) decorate the wall base; they never count
  toward capacity.
- **Ties** — two gifts arriving together paint in arrival order;
  top-gifter ties go to whoever reached the total first (object
  insertion order in the sort).
- **Disconnect** — painting and the showcase timer freeze; wall,
  queue and gifters are saved on every event and restored on
  reconnect/restart.

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: style thresholds
(`tagMaxCoins`, `bubbleMaxCoins`, `neonMinCoins`),
`photoStickerMinCoins`, `wallCapacity`, `milestoneEvery`,
`showcaseMs`, `queuePaintIntervalMs`, `commentQueueEnabled`,
`commentCooldownMs`, `likesPerSplatter`, `giftPaintGapMs`,
`wallTheme`.

## How to test

```bash
bash tests/run-all.sh 054-paint-wall
```

Or open `http://127.0.0.1:8901/games/054-paint-wall/?sim=1`.

## Test sequence (`tests/sequences/054-paint-wall.json`)

Join (paint can), two comments into the queue, small / medium /
large gifts (tag / bubble / gold + sticker), 120 likes (splatter),
share (highlight), follow (star), a 2,500-coin neon gift, then two
more queued comments. With the test capacity (10) and 2.5 s queue
paint rate, the queued names paint during the sequence and the
wall completes inside the harness window, proving the showcase +
top-gifter crowning.

## Judgment calls

- **Test-friendly timers/capacity:** `wallCapacity: 10` (real 40),
  `milestoneEvery: 5` (real 25), `queuePaintIntervalMs: 2500`
  (real 10000), `showcaseMs: 6000` (real 10000) so the harness
  genuinely completes a wall. Real values are in the comments.
- **Neon threshold 2,000 coins** (prompt: "very large", unstated);
  photo sticker from 500 coins ("big gifts", unstated). Both are
  settings.
- **Share/follow paint immediately** through the same FIFO as
  gifts (prompt: share "paints next", follow "paints with a star")
  rather than joining the comment queue.
- **Repeat names:** a viewer already on the wall or in the queue
  isn't re-queued by comments, but every gift paints a new piece —
  paying again earns a bigger style.

## Deviation from the prompt

The prompt recommends Unity/Godot 3D with a dynamic wall texture.
This build is **original canvas art**: a dusk street scene (lit
skyline, water tower, power lines with birds, crescent moon,
streetlights washing the wall) around an individual-brick wall
with ivy, cracks and ghost graffiti. Pieces paint into slots
around a sun-face mural centrepiece in their earned style — italic
tag with drips, outlined bubble, extruded 3D gold, flickering neon,
marker highlight, glowing star — with photo stickers, splatters
and pop-in spray mist. The artist (backwards cap, splattered
hoodie, mask at his neck) stands on a wheeled scaffold and aims
his spray can at each new piece, bowing for neon; queue viewers
wait in the foreground beside paint cans, a boombox, crate and
cone. No external assets, works fully offline. Spray hiss /
shutter sounds are the engine's synth pops, chimes and fanfare.
