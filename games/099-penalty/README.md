# Penalty — TikTok LIVE Game

A penalty shootout where every gift is a kick: the gifter steps up
wearing their name on the shirt for RED or BLUE against the AI
keeper. Bigger gifts place the ball better. Five kicks per side,
tie goes to sudden-death pairs, then a results ceremony and the
next shootout.

## How to play (viewers)

- **🎁 Gift (any tier)** — you are the next striker, name printed on
  the shirt, photo above it. Kicks queue in gift-arrival order; the
  queue strip shows the next kickers with photos. Small gift = 40%
  goal chance, medium = 70%, large = 90% (shown on screen before
  every kick). A paid gift never drops: overflow kicks carry into
  the next shootout.
- **💬 Comment `RED` / `BLUE`** — declare your side for your next
  kick. Undeclared gifters auto-join the side with fewer kicks
  taken+queued (ties alternate), so nobody waits for a side pick.
- **💬 Comment `KICK`** — one free kick per viewer per shootout
  (35% goal chance).
- **💬 Comment (other)** — crowd chant in the feed.
- **❤️ Likes** — every 100 likes charges crowd momentum: +10% goal
  chance on the next kick (meter in the header).
- **🔁 Share / ➕ Follow** — one free kick each per viewer per
  shootout (45%).
- **Join** — prompted to send a gift to take a kick.

## Input → action table

| Input | Effect | Notes |
|---|---|---|
| Gift small (1–99) | One kick, name on shirt | 40% goal chance |
| Gift medium (100–499) | One kick, better placement | 70% goal chance |
| Gift large (500+) | One placed/power kick | 90%, or guaranteed (`largeGuaranteedGoal`) |
| Comment `RED` / `BLUE` | Declare side | Applies to your next kick |
| Comment `KICK` | Free-kick queue | Once per viewer per shootout, 35% |
| Comment (other) | Crowd chant | Feed only, cooldown |
| Like (per 100) | Momentum charge | +10% on the next kick, one charge held |
| Share | Free kick | Once per viewer per shootout, 45% |
| Follow | Free kick | Once per viewer per shootout, 45% |
| Join (room entry) | — | "Send a gift to take a kick" prompt |

All chances/magnitudes are suggested defaults (not stated on the
source page) and editable in `SETTINGS` at the top of `game.js`.

## The shootout loop

Kick queued → striker introduced (name + photo, name on the shirt,
goal chance shown) → whistle, run-up, keeper dives → GOAL or SAVED
banner, scoreboard and kick dots update → next kick in the queue.
After 5 kicks each the higher score wins; a tie goes to
sudden-death pairs (score while the other side misses). The
ceremony shows the winner, final score, top scorers podium and the
best save (the highest-chance kick the keeper denied), then the
next shootout starts with any queued kicks carried over. If the
queue empties mid-shootout, bot kickers step in after an idle delay
so the screen never stalls; with an empty queue the keeper waits
under a "send a gift" banner.

HUD: RED/BLUE scores with per-kick dots (⚽ goal, ❌ saved), phase,
shootout clock and number, kick counter, queue count and next
kickers strip, momentum meter, top scorers, top gifters, stadium
feed.

Streamer controls: **⏭️ Next shootout** button (or `N`) ends the
shootout on the current score (tie → sudden death) or skips the
ceremony; **👟 Kick now** (or `Space`) queues a streamer kick.
Everything else is `SETTINGS`: kicks per side, optional shootout
timer, early-clinch on/off, kick spacing, goal chances per tier,
free-kick rules, momentum rate/boost, bot idle delay, ceremony
length.

## Depth pass (chat systems on top of the shootout)

One 48px strip between header and scene (scene height unchanged at
898px) shows the roar, the tactic vote, the live context
(laser/rally/golden ball/shield) and the top fan. All depth words
are exact-match (case-insensitive) and intercepted **before** the
`RED`/`BLUE`/`KICK` path, so a depth word never declares a side,
queues a kick or chants by itself; only a successful `TOPBIN`/`GOLD`
benefit auto-declares the side with fewer kicks taken+queued, like
a gift. Inactive `SHADE`/`RALLY`/`GOLD` are no-ops (no XP).

- **Spot roar / `TOPBIN`** — likes (+1 per 10), plain chat (+3, 5s
  per-viewer gate), `TOPBIN` pumps (+6, 5s gate), gifts
  (+6/+10/+14 by tier) and shares/follows (+5) raise the roar. At
  60–99, `TOPBIN` claims it: the claimer's side kicks at **+20%
  goal chance for 15s**, roar spent, claimer +10 XP. At 100
  unspent the **keeper reads the room**: crowd momentum is wiped
  and the leading side (goals, then kicks taken+queued) kicks at
  **−15% for 10s** — goals, kicks taken and the queue are never
  removed.
- **`POWER` vs `GLOVES` tactic vote** — first to 3 distinct voters,
  switchable, lasts 45s. `POWER`: every kick **+10%** goal chance.
  `GLOVES`: every kick **−10%** (keeper inspired). Voters +2 XP.
  Depth deltas stack with momentum and are clamped to 5–99% per
  kick; the kicker card shows the depth delta.
- **`LASER` hazard / `SHADE` counter** — 3 distinct viewers
  chanting `LASER` (or the periodic armed laser every ~50s once
  3+ fans have declared) puts a laser pointer in the striker's
  eyes: `SHADE` x3 distinct within 8s shades it out (+10 roar,
  shaders +5 XP), otherwise it bites — roar −15 (floored),
  momentum likes halved and any charged momentum lost. 20s chant
  cooldown after each laser.
- **`RALLY` comeback** — a side trailing by 2+ goals opens
  `RALLY` x3 distinct, locked on the trailing side: **+20% goal
  chance for 20s** plus a free 45% rally kick for the third
  rallier (ralliers +10 XP). Once per shootout, re-armed at the
  next shootout.
- **Golden ball / `GOLD`** — every 5 gifts a golden ball appears;
  `GOLD` claims it: a free **70% golden kick** for the claimer's
  side, +15 XP, and a **shield** that absorbs the next
  keeper-reads-the-room or laser bite.
- **Fan XP ranks** — chat 1, vote 2, share 3, follow/shade 5,
  gift 5/8/20 by tier, `TOPBIN`/`RALLY` 10, `GOLD` 15. Ranks Fan →
  Spot Regular (10) → Penalty Pro (25) → Top-Bin Artist (50) →
  Shootout Legend (100), persisted in `localStorage`
  (`099-penalty-fans`); reset clears them.

Proof: `node tests/depth-099.mjs` (42 checks: idle/geometry,
inactive no-ops, normal declare/kick flow exact, vote switch +
deltas, roar 59/60/99/100 boundaries, laser chant/shade/cooldown/
expiry bite, golden ball + shielded overflow, rally lock + re-arm
across shootouts, XP persistence across reload, flood, 0
pageerrors; screenshots `tests/screenshots/depth/099-*.png`).

## Edge cases

- **Spam** — kicks play one at a time from a FIFO queue with a
  visible count; free kicks are once per viewer per shootout;
  chants are cooldown-limited; likes are batched.
- **Empty room** — bot kickers take kicks after `autoBotMs` idle
  (0 disables) so the shootout completes unattended.
- **Side full** — a queued kick whose side already took all its
  kicks flips to the other side, or carries to the next shootout
  if both sides are done. Paid gifts are never dropped.
- **Tie** — sudden-death pairs until one side scores and the other
  misses; bots fill sudden death if the queue runs dry.
- **Disconnect** — timers freeze, a kick mid-flight pauses and
  resumes, the queue is preserved; shootout wins persist.

## How to test

```bash
bash tests/run-all.sh 099-penalty
```

Or open `http://127.0.0.1:8901/games/099-penalty/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/099-penalty.json`)

Join prompt, RED declaration, 100 likes charging momentum, a cheer,
then ten kicks alternating RED/BLUE — small/medium/large gifts, a
`KICK` free kick, share and follow free kicks — ending RED 4–2
BLUE, the ceremony, two overflow gifts carrying into shootout #2
and kicking there, so the screenshot shows the next shootout
underway.

## Judgment calls

- **Sides**: the prompt offers an AI keeper or a second team but no
  join keyword. This build runs RED vs BLUE shootout sides against
  one AI keeper; `RED`/`BLUE` comments declare a side and
  undeclared gifters auto-balance. `defaultSide` flips who takes
  the first undeclared kick.
- **No early clinch by default** — all 5 kicks per side are always
  taken (prompt test item); `earlyClinch: true` ends it once the
  result is mathematically decided.
- **Seeded goal rolls** (`rngSeed`, mulberry32): the same seed and
  gift tiers replay the same goal/save pattern, which makes the
  test sequence end deterministically; the seed advances across
  shootouts. `randomizeSeedOnLoad: true` gives a fresh pattern per
  stream.
- **Corner matchup** is visual only: shot corner derives from the
  kicker, the keeper dives with or against it on save/goal; the
  tier chance is the real mechanic.
- **Test scale**: kick spacing 700ms (real: 3000), ceremony 3.2s
  (real: 20s), bot idle 6s (real: 15s) so the harness genuinely
  plays a full 10-kick shootout, ceremony and next shootout; real
  values are in the settings comments.
- **Music**: no audio files ship (offline rule); the engine synth
  plays the whistle, goal fanfare, save groan and ceremony anthem.

## Deviation from the prompt

The prompt suggests a stylised 3D stadium in Unity with broadcast
camera cuts and goal replays. This build is a **CSS stand-in**
native to 9:16: floodlit night stadium, crowd strip, goal with net
and a diving keeper, the striker's shirt with the gifter's name
printed on it, ball flight to the corner, GOAL/SAVED banners and a
next-kickers queue strip — no external assets, fully offline.
