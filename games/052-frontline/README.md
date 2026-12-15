# Frontline — TikTok LIVE Game

A two-team soldier battle in a sunny town: viewers enlist as 🔴 Red
or 🔵 Blue soldiers with their name and photo, comments fire, likes
score, and gifts send paratroopers, helicopters and tanks. First
team to the target score — or the higher score when the round timer
expires — wins the round. A session scoreboard keeps rounds won,
and tied timers go to sudden death.

## How to play (viewers)

- **💬 Comment `A` or `1`** (or `RED`) — enlist 🔴 Red.
  **💬 Comment `B` or `2`** (or `BLUE`) — enlist 🔵 Blue.
- **💬 Any other comment** — auto-joins the smaller team
  (`autoBalance`), and every comment makes your soldier fire:
  +1 team point (2s per-viewer cooldown).
- **Switching teams** by commenting the other flag forfeits the
  round points you earned for your old team
  (`switchCostsRoundPoints`).
- **❤️ Likes** — every 20 likes = +1 team point, batched per team.
  A liker with no team auto-joins the smaller team.
- **🎁 Gifts** — war machines for your team, with your name on them:
  small = 🪂 paratrooper drop +5; medium = 🚁 helicopter strike
  +15; large = tank advance +30.
- **🔁 Share** — +5 team points and a reinforcement march-in.
- **➕ Follow** — enlist with a +5 head start for your team.
- **Join** — a soldier appears at the barracks (cosmetic).

## The loop

Team pick → battle with continuous scoring and gift strikes →
target score or timer ends the round (tie = sudden death, next
point wins) → victory screen with both MVPs and the session
scoreboard → next round. Viewers who don't re-pick stay on their
last team; round points reset, session wins persist.

## Depth systems (exact-word commands)

All depth words are exact-match only (`salvo please` is a normal
comment), no-op while inactive, and guarded out of the victory
phase. A one-row depth strip (artillery / vote / context / rank)
sits below the header; the scene is not shrunk.

- **💥 ARTILLERY + `SALVO`** — `SALVO` calls in coordinates (+6,
  5s per-viewer), normal comments (+3, 5s per-viewer), likes
  (+1 per 10, capped +25) and gifts (small +8, medium +12,
  large +18) charge the artillery. At 60–99, `SALVO` fires a
  barrage for **+8 to the caller's team** (auto-enlists the
  smaller team if needed). At 100 unspent it **MISFIRES**
  (−6 to the team that pushed it over).
- **⚔️ `ASSAULT` vs 🛡️ `FORTIFY` vote** — switchable, first to 3
  sets the orders for 45s. ASSAULT: every comment fires +2
  instead of +1. FORTIFY: likes score at 10 per point instead
  of 20, and share/follow give +8 instead of +5. A fresh vote
  can replace the active orders.
- **💣 MORTAR BARRAGE + `SANDBAG` ×3** — a barrage rolls in
  periodically (~50s, battle phase, combined score 20+, 2+
  soldiers) or when chat summons it with `MORTAR` (combined
  score 10+, 20s cooldown). Three distinct `SANDBAG` comments
  in 12s break it (**+4 to the sandbaggers' majority team**);
  if the timer expires first, the leading team takes −6.
- **🚩 `RALLY` ×3 comeback** — when a team trails by 15+ with
  the leader on 20+, three distinct `RALLY` comments from the
  trailing team (new callers enlist with them) surge **+10**.
  Once per round; closes unused if the deficit drops under 10.
- **🎖️ GOLDEN MEDAL + `MEDAL`** — every 5th gift drops a golden
  medal (max 3 pending); first `MEDAL` claims **+8 for their
  team and a shield** that absorbs that team's next penalty
  (misfire or mortar barrage).
- **🏆 Frontline XP** — comments, votes, salvos, sandbags,
  rallies, medals, gifts, shares and follows earn XP across 5
  ranks (Recruit → Private → Corporal → Sergeant → Captain),
  persisted in `localStorage` (`052-frontline-crew`); crew
  survives round resets, the test reset clears it.
  Artillery/vote/hazard/rally/medal/shield reset each round.

Depth proof: `node tests/depth-052.mjs` (37 checks, screenshots
in `tests/screenshots/depth/052-*.png`).

## Edge cases

- **Empty room** — two AI squads (Rex/Ruby vs Bolt/Bree, marked 🤖)
  hold the town; the battle only starts once ≥1 real viewer
  enlists. AI never scores.
- **Spam** — 2s comment cooldown, likes batched, gift machines play
  through the engine action queue one at a time.
- **Disconnect** — scores and timers freeze; resume on reconnect.
- **Soldier cap** — 10 on screen per team; everyone still scores.

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: team names/flags/keywords,
target score, pick-phase and round lengths, points per input,
gift→machine mapping, auto-balance, switch cost, soldier cap, AI
squads.

## How to test

```bash
bash tests/run-all.sh 052-frontline
```

Or open `http://127.0.0.1:8901/games/052-frontline/?sim=1`.

## Test sequence (`tests/sequences/052-frontline.json`)

Join, A/B/1/2 enlistments, 40 likes (+2), small gift (paratrooper),
medium gift (helicopter), large gift (tank), share reinforcement,
follow enlistment, an auto-balance comment, and a second large gift
that pushes Red to the target and triggers the victory screen.

## Judgment calls

- **Win conditions** are not stated on the source page; implemented
  the suggested default: first to target score or highest at timer
  expiry, sudden-death tiebreak, session rounds-won scoreboard.
- **Keywords** `A`/`1` and `B`/`2` are the suggested defaults
  (team names `RED`/`BLUE` also accepted), exposed as settings.
- **Gift→machine mapping** (small/medium/large → paratrooper /
  helicopter / tank, +5/+15/+30) is the suggested default.
- **Test-friendly timing**: `targetScore: 55`, `pickPhaseMs: 4000`,
  `roundMs: 45000` so the harness sees a full round win; real
  stream values are 100, 20000 and 270000, noted in comments.
  Scoring during the short pick phase already counts (warm-up
  skirmish) so early enlisters aren't ignored.
- **Likes/gifts/shares/follows with no team** auto-join the smaller
  team so the action always counts for someone.

## Deviation from the prompt

The prompt suggests stylised 3D (Unity/Godot) with camera zooms on
gift strikes. This build is a **CSS/emoji stand-in**: a sunny town
backdrop with a central fountain square, photo-badge soldiers
marching on each flank, emoji war machines named for their gifter,
and a red/blue tug-of-war score bar — no external assets, works
fully offline.
