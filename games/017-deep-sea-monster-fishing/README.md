# Deep Sea Monster Fishing — TikTok LIVE Game

A co-op tug-of-war: the whole chat reels a giant sea monster up from the
deep before the fishing line snaps.

## How to play (viewers)

- **No join step** — everyone in the chat is on the same team pulling
  together. Your first like/comment of the round marks you as a "puller"
  and your contribution counts toward the round leaderboard.
- **❤️ Like** — reels in (small pull per like; likes are batched into a
  continuous reel rate, not per-event physics).
- **💬 Comment** — a stronger pull than a like (−2 m), per-viewer cooldown
  ~3 s to stop spam.
- **🔁 Share** — cools the line (−15 heat), per-viewer cooldown ~10 s.
- **🎁 Gift** — depth bomb / rescue sub by tier:
  - **Small gift** — depth bomb 💣: stuns the monster, pauses heat gain
    for 5 s.
  - **Medium gift** — bigger bomb + partial line cooling (−30 heat).
  - **Large gift** — rescue submarine 🚢: hauls the monster up 30 m and
    fully cools the line.
- **Follow** — one-off pull burst (−5 m). **Join** — welcome only.

## Depth systems (chat commands)

Commands are exact-word, case-insensitive comments (`GRAB`, `grab` work;
`GRAB!` is a normal pull comment). A command comment is consumed — it does
not also pull, and it ignores the comment cooldown. Commands with nothing
to act on are harmless no-ops with a hint in the crew feed. The depth strip
under the heat bar shows all five systems live.

- **🪙 Treasure chest / `GRAB`** — every 40 m pulled (lifetime, across
  rounds) a chest surfaces for 45 s. First `GRAB` claims it: hauls the
  monster up 10 m, cools the line 20, +15 Sailor XP. Extra chests queue
  and surface one at a time; an unclaimed chest sinks (missed).
- **⚙️ Winch charge / `HEAVE`** — helping charges the winch: comment +4,
  share +8, follow +10, small/medium/large gift +12/+18/+25, chest +6.
  At 70+ type `HEAVE` for a power haul (−15 m, −10 heat, +10 XP). Letting
  charge hit 100 unspent **overwinds**: charge resets and the line strains
  +15 heat (capped at 99, so it never snaps by itself).
- **🐙 Kraken rage / `CHOP`** — the first time each round the monster is
  pulled to half its starting depth it rages: tentacle on the boat, heat
  builds 1.5× faster for 45 s. Three **distinct** viewers typing `CHOP`
  (+5 XP each) cut the tentacle: −25 heat, −5 m. If nobody chops in time
  the monster dives +20 m and strains the line +10 heat.
- **🗳️ `BAIT` / `CHUM` vote** — one vote per viewer, lasts 60 s, +2 XP for
  a first vote. Whichever side strictly leads sets the buff (tie = none):
  **BAIT** winning makes comment pulls −3 m (base −2); **CHUM** winning
  makes shares cool −25 (base −15).
- **⚓ Sailor ranks (XP)** — every kind of help earns XP (like event +1,
  comment +1, vote +2, share +3, follow/chop/small gift +5, heave/medium
  gift +10, grab +15, large gift +20) and ranks persist across rounds:
  Deckhand 0 → Rigger 10 → Harpooner 25 → Captain 50 → Krakenbane 100.
  Top sailor shows in the depth strip.

## Objective, win, lose

Pull the monster to the surface (depth 0) = **catch** 🎉, top puller named
by name, next round starts deeper with faster heat gain. If line heat hits
100 the line **snaps** 💥, the monster escapes, the top puller is still
named, and the next round starts one depth level shallower. Line heat rises
constantly and faster at greater depth. In an empty room heat still rises
slowly and the monster slowly sinks back, so the round stalls rather than
auto-winning ("chat needed").

## Top puller and ties

The round leaderboard ranks viewers by total metres pulled. Ties are broken
by **earliest to reach the tied total**. Recent gifters' names float up as
bubbles.

## Round structure

Round loop: monster appears at a starting depth → chat reels while heat
builds → shares and gifts manage heat and add bursts → monster surfaces =
catch + celebration + top puller named → next round deeper. Suggested round
length 2–5 minutes depending on chat activity.

## Edge cases

- **Spam:** per-viewer comment (3 s) and share (10 s) cooldowns, like
  batching — a single user cannot solo the round.
- **Disconnect:** depth and heat freeze; the round resumes on reconnect.
- **Tie:** earliest to reach the tied total wins the top-puller spot.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: starting depth per
round and depth increase per catch, heat build rate, like/comment pull
values, share cooling value, gift→bomb/sub mappings and thresholds, snap
penalty (one level shallower), round-end length, and the depth systems
(chest interval/window/reward, winch HEAVE threshold and overwind heat,
rage depth fraction/window/chops, BAIT/CHUM vote length and buffs), music and sound-effect
volumes (mute via `TikLive.audio.setMuted(true)` from the `?sim=1` panel),
reset (`TikLive.registerGame` reset, or the Reset button in the `?sim=1`
panel).

## How to test

```bash
bash tests/run-all.sh 017-deep-sea-monster-fishing
```

Or open `http://127.0.0.1:8901/games/017-deep-sea-monster-fishing/?sim=1`
and use the simulator panel.

## Test sequence (`tests/sequences/017-deep-sea-monster-fishing.json`)

Covers: join (no sign-up), likes (reel rate), comment (strong pull),
a small gift (depth bomb stun), a medium gift (bomb + cooling), a large
gift (rescue sub haul + full cool), share (line cooling), follow (pull
burst). The harness asserts game state changes after the sequence.
