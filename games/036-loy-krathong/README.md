# Loy Krathong — TikTok LIVE Game

A Loy Krathong temple fair on a river at night. Gifts float krathongs
full of coins downstream; swimmers, hook poles and boats collect them.
The viewer with the most coins when the round timer ends is crowned
"River Star", fireworks go off, and a new round begins.

## How to play (viewers)

- **Comment `SWIM` / `HOOK` / `BOAT`** — spawn or switch your
  collector (first word wins; any other comment spawns a swimmer).
  One collector per viewer; switching mid-round waits until the
  current catch finishes.
  - **Swimmer** — slow, collects 1 krathong per catch.
  - **Hook pole** — stands on the bank, slides along it, pulls
    krathongs in from medium range.
  - **Boat** — fast, carries up to 3 krathongs at once.
- **🎁 Gift** — launches a krathong: small = 10 coins, medium = 50
  coins with a candle glow, large = a golden krathong with 200 coins
  that drifts faster.
- **❤️ Likes** — each like nudges your collector's speed; every 25
  likes from you = a current boost pushing krathongs toward your
  side of the river.
- **🔁 Share** — launches a free small krathong in your name.
- **➕ Follow** — your collector gets a lantern that doubles its
  collection radius for 30s.
- **Join** — a firefly effect, no game effect.

## Depth systems (exact-word chat commands)

A compact strip under the header tracks all of these live. Depth words
are exact-match only (`wish please` is a normal comment) and each has
its own dedupe; typing one also launches your swimmer if you have none.

- **🌕 Moonlight meter → `WISH`** — comments (+3, 5s per-viewer gate),
  likes (+1 per 10, cap 25 per event), gifts (+8/+12/+18 by tier),
  shares (+5) and follows (+8) charge the full moon. At **60–99** anyone
  can type `WISH`: every collector gets **+20 coins and a 15s lantern**
  (caller +10 XP). If it hits **100 unspent, river mist rolls in** for
  12s: every collector −10 coins, collectors slowed to 60%, krathongs
  hurry downstream 30% faster. Spend it before it mists over!
- **🪷 `LOTUS` vs 🌼 `MARIGOLD` vote** — vote for the krathong style
  (switchable, tie = plain banana leaf, first vote +2 XP). LOTUS
  leading: every catch pays **+5 bonus coins**. MARIGOLD leading:
  collectors move **+25% faster**.
- **💨 Monsoon gust → `SHELTER` ×3** — a gust sweeps the river
  periodically (first ~50s in, then every ~60s; chat can also summon
  one with `GUST`, 20s cooldown). For 15s krathongs race away 60%
  faster and collectors are slowed to 75%. Three distinct viewers
  typing `SHELTER` shield the candles: gust ends, river calms (drift
  60% for 8s), shelter crew +5 XP each.
- **🪷 `RELAUNCH` ×3 comeback** — when a collector trails the leader by
  60+ coins (leader at 60+), a relaunch opens once per round. Three
  distinct viewers typing `RELAUNCH` float the trailers a second
  krathong: **+30 coins, 20s lantern, speed boost**, repositioned
  mid-river (crew +10 XP each).
- **🌸 Golden Bloom every 5 gifts** — every 5th gift blooms a golden
  lotus on the river (max 3 waiting). First viewer to type `BLOOM`
  claims **+60 coins and a 30s lantern** (+15 XP).
- **🏆 River Crew ranks** — XP for playing (comments 1, votes 2, shares
  3, follows/shelter 5, gifts 5/8/20, wish/relaunch 10, bloom 15):
  River Guest → Krathong Maker (10) → Lantern Keeper (25) → Festival
  Guide (50) → Moonlit Legend (100). XP **persists in localStorage**
  across rounds and reloads; the strip shows the top crew member.
  Moon/vote/gust/relaunch reset each round; crew XP and unclaimed
  blooms carry over.

## The loop

Krathongs spawn from gifts (plus a slow ambient trickle so the river
is never empty) → they drift downstream with the current → collectors
move to intercept automatically → on contact the krathong is
collected, coins pop up and are credited → the leaderboard updates
live → the round ends, the River Star is announced, a fireworks
intermission runs, and the next round starts. Krathongs that drift
off the bottom of the screen are lost.

## Ties and edge cases

- **Tie at round end** — broken by most krathongs collected, then
  earliest first collection.
- **River cap (~40)** — excess gift krathongs queue and launch as
  slots free up; the queue count shows in the HUD.
- **Empty room** — the ambient trickle keeps krathongs flowing and
  two NPC collectors (Nok the swimmer, Chai the boat) gather them so
  the scene stays alive. NPC coins never appear on the leaderboard.
- **No coins collected** — no River Star is crowned that round.
- **Disconnect** — the round timer and krathong drift freeze; the
  game resumes on reconnect.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: round length,
intermission length, river cap, ambient trickle rate, coin values per
gift tier, collector speeds / radii / boat capacity, likes per current
boost, lantern duration, NPC collectors, river speed.

## How to test

```bash
bash tests/run-all.sh 036-loy-krathong
node tests/depth-036.mjs   # depth systems proof + screenshots
```

Or open `http://127.0.0.1:8901/games/036-loy-krathong/?sim=1`
and use the simulator panel.

## Test sequence (`tests/sequences/036-loy-krathong.json`)

Covers: `SWIM` / `BOAT` / `HOOK` collector spawns, small / medium /
large gifts (10 / 50 / golden 200-coin krathongs), 25 likes (current
boost), share (free krathong), follow (lantern), a plain comment
(default swimmer spawn), a collector switch (`BOAT` after `SWIM`),
and a second 25-like boost. The short test round (45s) means the
round can end during a longer session.

## Judgment calls (decided for this build)

- **Round is 45s in the test default** (`SETTINGS.roundMs: 45000`)
  so the harness can see a round end; the prompt suggests 3 minutes
  for a real stream.
- **"Liker's side"** for the current boost = the liker's collector's
  position: krathongs drift horizontally toward it for 2s.
- **Boat capacity** means a boat collects up to 3 krathongs in a row
  before a short catch pause; a swimmer pauses after every catch.
  Coins are credited per krathong, immediately.
- **Collector switching** waits for the current catch to finish
  (carried krathongs = 0) before the type changes, per the prompt.
- **Likes are counted per viewer** (not through the batched like
  meter, which drops viewer identity) — the 25-like threshold needs
  to know *who* liked. The speed nudge applies per like.
- **Hook pole side** alternates left/right bank by spawn order.

## Deviation from the prompt

None material. The river, temple banks, lanterns and krathongs are
all canvas-drawn (no external images); the "soft Thai-fair music bed"
is not synthesised — the audio bus plays plucks/chimes on collection
and firework booms on round end, with the engine mute toggle.
