# Push Battle — TikTok LIVE Game

A head-to-head shove match: viewers type **A** or **B** to join a
side, and every comment and gift pushes their side's champion across
a platform over lava. Shove the rival champ off the edge to take the
round; best of 3 rounds takes the match.

On-screen prompt, as stated on the source page:
**"Comment A or B to push!"**

## How to play (viewers)

- **💬 Comment `A`** — join 🔴 team A (RED, 🦍 champ) and shove +1.
  **💬 Comment `B`** — join 🔵 team B (BLUE, 🦏 champ) and shove +1.
  Your first pick locks your side for the match (setting to allow
  switching). You appear as a pusher on your side's rail with your
  name and photo.
- **💬 Any comment after joining** — +1 push unit for your side
  (per-viewer cooldown).
- **❤️ Likes** — 10 likes = 1 push unit for the liker's side,
  batched every second and capped per batch so a like bot can't
  one-shot a round; excess carries over, never drops.
- **🎁 Gifts** — small +3, medium +8, large +20 push units with a
  lunge from a pusher carrying the gifter's photo; large gifts shake
  the screen. Gift shoves queue at most one per 200 ms.
- **🔁 Share** — +5 push burst, once per viewer per round.
- **➕ Follow** — joins a side with a +5 burst.
- **Join (room entry)** — prompted to type A or B.

A gift/share/follow from an unjoined viewer auto-backs the trailing
side and joins them to it — a paid gift always pushes something.
Unjoined likers' likes also count for the trailing side (likers
don't auto-join). Pushes sent during the round-end recap are banked
and fire when the next round starts.

## Depth pass (2026-12-15)

Bespoke systems on one compact 48px depth strip below the header
(scene height unchanged at 966px); all depth words are exact-match
(case-insensitive) and intercepted before the A/B join path, so they
never join a side or push by themselves — only a successful
HEAVE/GLOVE benefit auto-backs the trailing side, and inactive
BRACE/RALLY/GLOVE are no-ops (no XP):

- **Magma pressure / HEAVE** — likes (+1 per 10), plain chat (+3,
  5s per-viewer gate), HEAVE pumps (+6, 5s), gifts (+6/+10/+14 by
  tier), shares and follows (+5) raise the magma. At 60–99, **HEAVE**
  claims it: the claimer's side shoves +6 units at once. At 100
  unspent a **lava surge** shoves the leading champ back 8 units
  toward centre, floored at centre — scores and push power are
  never wiped.
- **SURGE vs ANCHOR vote** — first to 3 distinct voters (switchable)
  sets the tactic for 45s: SURGE gives every viewer push +1 bonus
  unit; ANCHOR pauses the centre decay (0.25 → 0/s).
- **QUAKE / BRACE** — 3 distinct viewers chanting **QUAKE** (or the
  periodic armed quake with 3+ sided viewers) starts an 8s hazard;
  **BRACE** x3 distinct holds the platform (+10 magma), or expiry
  bites: magma −15 (floored) and the meter halved toward centre.
- **RALLY comeback** — a side trailing by 16+ units (half the edge)
  opens **RALLY** x3 distinct: the locked trailing side shoves +8.
  Once per round, re-armed each round.
- **Golden glove** — every 5 gifts a golden glove drops; **GLOVE**
  claims it for a +5 shove and a shield against the next lava
  surge or quake bite.
- **Push Crew XP ranks** — Pusher / Shove Crew / Bruiser / Titan /
  Lava Legend (0/10/25/50/100 XP), persisted in localStorage
  (`098-push-battle-fans`); reset clears them.

Proof: `node tests/depth-098.mjs` — 50/50 (idle/strip geometry,
inactive no-ops, normal A/B/gift/like/share/follow flow, vote
deltas, 59/60/99/100 boundaries with setback floor, quake brace +
expiry, glove + shield, rally re-arm per round, XP persistence,
flood, 0 pageerrors), screenshots
`tests/screenshots/depth/098-{idle,busy,phone}.png` vision-read.
Weak spots: magma has no decay; periodic quake is armed but not
waited out in the test; engine legend/MVP cards transiently cover
the scene top in floods (pre-existing).

## Input → action table

| Input | Effect | Magnitude / cooldown |
|---|---|---|
| Comment `A` / `B` | Join that side + shove | +1; side locked per match |
| Comment (any, joined) | Push for your side | +1; per-viewer cooldown |
| Likes | Push for liker's side | 10 likes = +1, batched 1s, capped |
| Gift small | Strong push + lunge | +3 |
| Gift medium | Bigger push | +8 |
| Gift large | Massive push + screen shake | +20 |
| Share | Push burst | +5, once per viewer per round |
| Follow | Join + push burst | +5 |
| Join (room entry) | — | "Comment A or B to push!" prompt |

Magnitudes are suggested defaults (not stated on the source page)
and editable in `SETTINGS` at the top of `game.js`.

## The match loop

Countdown-free start → both sides push, the tug-of-war meter and the
champions swing in real time (with a slow decay back toward centre)
→ a champ is driven past the edge line and falls into the lava
(round win), or the round timer expires and the side with more push
power at the buzzer wins → recap with the MVP and top-3 pushers of
the winning side → next round, meter reset, sides carry over. First
to 2 rounds wins the match; a champion celebration precedes the next
battle. A dead tie at the buzzer triggers sudden death — first shove
wins.

HUD: sliding 🔴/🔵 tug-of-war meter with centre marker, team counts,
round score and timer, per-side push-power bars, side rails of
pushers with photos (capped, rest as +N), top pushers per side, and
the battle feed. Each champion wears the photo and name of whoever
shoved for that side last.

## Edge cases

- **Spam** — per-viewer comment cooldown, like batching with a
  per-second cap (excess carries over), gift shoves queued one per
  200 ms.
- **Empty room** — both champs auto-lean alternately at a slow
  baseline (capped well short of the edge) so rounds still resolve
  at the buzzer or in sudden death. Stops the moment anyone joins;
  set `autoPushMs: 0` to disable. Gifts never trigger the fallback.
- **One-sided room** — a flashing callout recruits for the empty
  side ("🔵 Team B needs you — comment B!").
- **Tie** — equal push at the buzzer goes to sudden death; if it
  stays deadlocked, sudden death extends. In an empty room the
  auto-lean resolves it.
- **Disconnect** — meter, decay and timers freeze; match wins
  persist and restore.
- **Side switching** — locked by default; a locked viewer's A/B
  comment still pushes for their own side. `allowSwitch: true`
  unlocks it.

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: team names/colours/champs,
join keywords, push power per comment/like batch/gift tier, decay
rate, edge distance, round timer, rounds to win, pushers shown per
side, auto-lean on/off, auto-back rule. Live keys: **A**/**B** shove
that side (or click a champion), **R** resets the match.

## How to test

```bash
bash tests/run-all.sh 098-push-battle
```

Or open `http://127.0.0.1:8901/games/098-push-battle/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/098-push-battle.json`)

Join prompt, A/B side picks with join shoves, a 30-like batch pushing
for A, small/medium/large gifts swinging the meter both ways, a
share burst, an unjoined follower auto-backing trailing team A, an
unjoined large gifter auto-backing A, more A gifts and a share
driving B's champ off the edge for round 1, then round 2: a comment
shove, large + medium gifts, a share and a small gift shoving B off
again for the match, and a fresh battle starting with a B comment
and an A pick — so the screenshot shows the next match underway.

## Judgment calls

- **Join flow is stated** (type A or B, exact prompt kept); all
  magnitudes, timers and the best-of-3 structure are the prompt's
  suggested defaults, implemented as editable settings.
- **Join comment also shoves +1** (the table lists joining and
  comment-pushes separately; making the join itself push feels
  right and is covered by the same cooldown).
- **Unjoined gifters/sharers/followers auto-back the trailing
  side** and join it, so a paid gift never drops and one-sided
  stomps self-balance. Flip `autoBackSide` to `'A'` or `'B'` to
  always back that side. Unjoined likes follow the same rule
  without joining the liker.
- **Side lock lasts the whole match**, not just the round (sides
  carry between rounds); `allowSwitch` flips it.
- **Buzzer win** needs a lead of at least 1 unit; anything closer
  is a tie and goes to sudden death.
- **Test scale**: edge at 32 units (real: 100), round 25s (real:
  90s), recap 2s (real: 10s), match ceremony 2.6s (real: 20s),
  sudden death 8s (real: 15s), comment cooldown 1.2s (real: 2s),
  one-sided callout after 8s (real: 30s) so the harness genuinely
  shoves a champ off twice and wins the match; real values are in
  the settings comments.
- **Music**: no audio files ship (offline rule); the engine synth
  plays shove thuds, large-gift fanfares and round celebrations.

## Deviation from the prompt

The prompt suggests a cartoon arena (web canvas or Godot) with chunky
pushers leaning into each other and a camera zoom toward the losing
edge. This build is a **CSS/emoji stand-in** native to 9:16: a
circular stone platform over lava under clouds, 🦍 vs 🦏 champions
that slide and lunge with the meter (the loser tumbles into the lava
on an edge win), pusher rails with viewer photos on both sides, and
a big sliding tug-of-war bar — no external assets, fully offline.
