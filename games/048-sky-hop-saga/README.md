# Sky Hop Saga — TikTok LIVE Game

An anime sky-island jumping game: one hero auto-hops up numbered
floating islands while the chat picks Sabotage or Rescue and tilts
the odds.

## How to play (viewers)

- **Comment `SABOTAGE` or `1`** — joins the Sabotage side (+1
  sabotage point). **Comment `RESCUE` or `2`** — joins the Rescue
  side (+1 rescue point). One side per viewer per run; your name +
  photo appear on that side's roster. Further side comments from
  the same viewer add +1 each (2s cooldown).
- **❤️ Likes** — feed your chosen side: 50 likes = 10 points to
  that side (batched per liker). Likes from a viewer who has not
  picked a side yet bank nothing — pick a side first.
- **🎁 Small gift** — small kick (−1 island) for Sabotage, small
  lift (+1) for Rescue.
- **🎁 Medium gift** — giant kick (−3) for Sabotage, airship
  (+3) for Rescue.
- **🎁 Large gift** — storm gust (−5) for Sabotage, sky-whale
  carry (+5) for Rescue.
- **🔁 Share** — +20 points to your side's meter (pick a side
  first).
- **➕ Follow** — your first side pick counts double (+2 instead
  of +1).
- **Join (room entry)** — a cloud puff appears (cosmetic).

## The loop

Hero starts at island 1 and auto-hops up one island every 4s →
side meters fill from chat → a full meter (100 points) fires a
giant kick (hero drops 3 islands) or an airship lift (hero rises
3) → hero climbs or falls → top island or bottom ends the run →
results screen (top saboteur, top rescuer, highest island) →
15s intermission, then a new run with fresh side picks.

## Win / lose

- **Win:** hero reaches the top island (island 20, configurable).
- **Lose:** hero falls to island 0.
- **Tie:** a kick and a lift firing in the same tick — the lift
  wins (rescue beats sabotage; `tieLiftWins` setting flips it to
  both landing as a net move).

## Depth systems (exact-word commands)

All depth words are exact-match only (`gust please` is a normal
comment), no-op while inactive, and guarded to the run phase —
during intermission/results they do nothing. Island stays clamped
0–20 and the kick/lift tie rule is unchanged. A one-row depth strip
(wind / vote / context / crew rank) sits below the header.

- **💨 WIND + `GUST`** — comments (+3, 5s per-viewer cooldown),
  likes (+1 per 10, capped +25) and gifts (small +8, medium +12,
  large +18) charge the wind. At 60–99, `GUST` spends it for
  **+2 islands**. At 100 unspent it breaks as a **DOWNDRAFT**
  (−2 islands).
- **🎈 `BALLOON` vs ⚓ `ANCHOR` vote** — switchable, first to 3
  sets the sky for 45s. BALLOON: rescue meter gains ×1.5.
  ANCHOR: sabotage kicks/gifts softened by 1 island (a −1 kick
  fizzles to 0). A fresh vote can replace the active sky.
- **⛈️ STORM CELL + `SHELTER` ×3** — a storm cell rolls in
  periodically (~50s, hero on island 6+, room not empty) or when
  chat summons it with `STORM` (island 4+, 20s cooldown). Three
  distinct `SHELTER` comments ride it out (+1 island); if the 15s
  timer expires first, the hero drops 3 islands.
- **🪽 `WINGS` ×3 comeback** — after a fall of 3+ islands below a
  run peak of island 7+, three distinct `WINGS` comments swoop
  the hero back up +3 islands. Once per run.
- **🪶 GOLDEN FEATHER + `FEATHER`** — every 5th gift drops a
  golden feather (max 3 pending); first `FEATHER` claims
  **+2 islands and a shield** that absorbs the next sabotage
  kick/gift.
- **🏆 Sky Crew XP** — comments, votes, gusts, shelters, wings,
  feathers, gifts, shares and follows earn XP across 5 ranks
  (Cloud Cadet → Gust Rider → Island Hopper → Sky Captain →
  Storm Legend), persisted in `localStorage`
  (`048-sky-hop-saga-sky-crew`); crew survives run resets, the
  test reset clears it. Wind/vote/hazard/wings/feather/shield
  reset each run.

Depth proof: `node tests/depth-048.mjs` (35 checks, screenshots in
`tests/screenshots/depth/048-*.png`).

## Edge cases

- **Empty room:** the hero hops at half speed with an occasional
  gentle lift every 12s, so the scene keeps moving; the side
  meters only fill from chat.
- **Spam:** comment points are per-viewer rate-limited (2s);
  meter points are capped at 100 per side per second, so one
  spammer cannot dominate a meter.
- **Disconnect:** hero position and meters freeze, resume on
  reconnect.
- **Session best:** the highest island across all runs is kept
  and shown in the HUD.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: top island,
hop interval, intermission length, meter threshold, kick/lift
strength, like→point rate, gift→action mapping, side keywords,
tie rule, large-gift direction (`largeGiftAlwaysLift`), empty-room
behaviour, auto-start next run.

## How to test

```bash
bash tests/run-all.sh 048-sky-hop-saga
```

Or open `http://127.0.0.1:8901/games/048-sky-hop-saga/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/048-sky-hop-saga.json`)

Covers: `RESCUE` and `SABOTAGE` side picks, likes filling both
meters to 100 (airship lift + giant kick fire), medium gift
(airship, Rescue side), large gift (storm gust, Sabotage side),
small gift (Rescue lift), share before and after picking a side
(+20 only once a side is picked), follow then `2` (double first
pick). The hero climbs several islands during the sequence.

## Judgment calls

- **Hop interval is 1.5s in the test default**
  (`hopIntervalMs: 1500`) so the harness sees progress; the real
  stream value is 4s — set it there. Intermission is 5s in test
  (real 15s).
- **Side keywords** were not stated on the source page, so
  `SABOTAGE`/`1` and `RESCUE`/`2` are the suggested defaults,
  exposed as settings.
- **Likes with no side:** the prompt's table says likes feed "the
  leading side's meter", the task brief says they feed "the
  liker's chosen side" — this build follows the brief (liker's
  side); likes from a viewer with no side add nothing until they
  pick one.
- **Large gift direction:** a large gift fires for the gifter's
  side — Rescue gets the sky-whale carry (+5), Sabotage gets the
  storm gust (−5). `largeGiftAlwaysLift: false` by default; set it
  to `true` to make every large gift a lift regardless of side.
- **Meter-full carry-over:** points above 100 stay in the meter
  toward the next kick/lift instead of being discarded.

## Deviation from the prompt

The prompt recommends Unity/Godot for a 2.5D anime scene. This
build is a **hand-drawn canvas scene** (original art, no external
assets, works fully offline): a camera that follows the hero up
detailed floating islands (trees, palms, mushroom houses,
waterfalls, crystals, numbered badges, crowned top island), a big
anime hero with scarf/headband and happy/dizzy/scared expressions,
Sabotage imp and Rescue angel mascots with roster minis and meter
tubes, plus animated airship, sky-whale and storm-cloud events.
