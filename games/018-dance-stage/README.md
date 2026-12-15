# Dance Stage — TikTok LIVE Game

A gift-driven dance show: four dancers wait on a neon club stage, and every
gift sends one of them forward to dance for the viewer who sent it. No win
or lose state — a continuous performance. Every 10 minutes a show segment
ends with a finale group dance and the next show begins.

## Deviation from the source prompt (documented)

The source specifies **"real video dancers"** — pre-recorded video of real
performers. This project is offline with no video assets, so that cannot be
built here. Instead the four dancers are **animated stylised CSS figures**
(distinct outfits, colours, skin/hair, and a signature dance-move animation
each). Everything else follows the prompt: one dancer steps forward per
gift, gifter name + photo in the lower-third banner, group dance and twerk
show on big gifts, queued dances, crowd energy from likes, shout-outs from
comments, spotlight flash on follow.

## The dancers

- **Ruby** — pink sequin dress, Bounce
- **Kai** — cyan streetwear, Spin
- **Luna** — purple sparkle jumpsuit, Wave
- **Milo** — amber retro jacket, Shuffle

## How to play (viewers)

- **🎁 Gift (any)** — one dancer steps forward and dances a solo routine
  (8–15s) with your name and photo in the lower-third banner. Dancers rotate
  in order by default (see settings for random / tier-picked rotation).
- **🎁 Gift over 100 coins** — GROUP DANCE: all four dancers together (12s).
- **🎁 Gift 500+ coins** — TWERK SHOW: one dancer takes the stage (10s).
  Toggleable off by the streamer (`twerkEnabled`).
- **❤️ Like** — crowd energy: the stage lights pulse and the energy bar
  rises (batched). Energy slowly drains, so the room has to keep it up.
- **💬 Comment** — shout-out on screen and in the feed; no dancer trigger.
- **Follow** — spotlight flash + your name on the stage screen.
- **Share** — small energy boost. **Join** — welcome only; the gift itself
  is the entry (no join keyword, per the prompt).

## Depth systems (comment commands, exact word, case-insensitive)

Normal comments still get their shout-out; these exact-word commands are
consumed by the depth systems instead (anything else, e.g. "encore please",
is a normal shout-out):

- **🗳️ RUBY / KAI / LUNA / MILO** — request vote: one vote per viewer
  (re-voting moves your vote; ties go to the earlier dancer in
  Ruby→Kai→Luna→Milo order). The leader dances the **next solo** instead of
  the rotation pick (rotation resumes where it left off), then votes reset.
  Group/twerk gifts don't consume votes. First vote each round: +2 Fan XP.
- **👏 ENCORE** — during a live dance, 3 distinct viewers commenting ENCORE
  extend that dance **+6s** and add **+15 energy**, once per dance.
  Each encore voter: +3 Fan XP. No dance live (or already extended) = no-op.
- **🔥 DROP / hype meter** — gifts build hype +18, shares +10, follows +8.
  At **70–99 hype**, DROP spends it on a **BEAT DROP**: +25 energy and
  **x2 energy gains for 20s** (+10 Fan XP for the dropper). Let hype hit
  **100** unspent and the speakers blow: hype resets, **−30 energy**.
- **🎤 MIC / Golden Mic** — every **500 coins** gifted in total buries a
  Golden Mic on stage for **45s** (extra milestones queue up as pending).
  First viewer to comment MIC claims it: a **free GROUP DANCE** queued for
  them +20 Fan XP. Unclaimed, it sinks and is lost.
- **⭐ Fan ranks** — helping earns Fan XP: normal comment +1, request vote
  +2, follow/share +2, encore +3, gift +5 (small) / +12 (over 100 coins) /
  +20 (500+), DROP +10, MIC claim +20. Ranks: Warm-Up (0), Backstage (10),
  Front Row (25), Superfan (50), Legend (100). The depth strip under the
  energy bar shows votes, encore count, hype, mic progress and the top fan.

## Gift floods

Gifts queue back-to-back so dances never overlap. The queue count is shown
at the top; the visible number caps at 9 (`queueDisplayCap`) while counting
continues past it.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: rotation mode
(`rotate` / `random` / `tier-picked`), solo dance length range, group-dance
and twerk thresholds and lengths, `twerkEnabled` toggle, `showPhotos`
toggle, queue display cap, energy rates, show length. Mute via
`TikLive.audio.setMuted(true)` from the `?sim=1` panel. Disconnect freezes
the show; the queue survives a short reconnect and dances resume in order.

## How to test

```bash
bash tests/run-all.sh 018-dance-stage
node tests/depth-018.mjs   # depth systems proof + screenshots
```

Or open `http://127.0.0.1:8901/games/018-dance-stage/?sim=1` and use the
simulator panel.

## Test sequence (`tests/sequences/018-dance-stage.json`)

Covers: join, likes (crowd energy), a comment (shout-out), a small gift
(solo dance), a medium gift over 100 coins (group dance), a large gift
(twerk show), two more small gifts (queueing), follow (spotlight flash +
name on screen), share, and a second comment.
