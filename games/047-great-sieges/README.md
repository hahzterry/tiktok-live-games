# Great Sieges — TikTok LIVE Game

A historic siege campaign: the chat's army batters a walled city
until its walls fall, then marches on to the next city.

## How to play (viewers)

- **Comment `JOIN`** — marches in as a soldier, with your name and
  photo on a shield/banner in the army ranks. Once per viewer per
  siege; repeat `JOIN` does nothing new.
- **Any other comment** — a ram push: small wall-damage tick
  (0.5% per comment, per-viewer cooldown 2s).
- **❤️ Likes** — every 20 likes = 1% wall damage, shown as a ram
  strike (batched).
- **🎁 Small gift** — arrow volley, −4% wall.
- **🎁 Medium gift** — catapult stone, −10% wall.
- **🎁 Large gift** — battering-ram charge / trebuchet, −20% wall.
- **🔁 Share** — +3 reinforcement soldiers march in (cosmetic).
- **➕ Follow** — joins as an officer / banner-bearer (larger
  soldier, gold frame). An existing soldier is promoted instead.
- **Join (room entry)** — a tent appears in the camp (cosmetic).

## Depth systems (exact whole-comment words, no-op when inactive)

- **🥁 WAR DRUMS / `CHARGE`** — comments (+3, per-viewer 5s gate),
  likes, gifts, shares and follows beat the drums. `CHARGE` at
  60–99: the whole army surges, −8% wall. Hitting 100 unspent is a
  **MUTINY**: soldiers scatter and defenders repair +8% wall.
- **🐏 `RAM` vs 🏹 `ARROWS` war-plan vote** — first to 3,
  switchable, plan lasts 45s. RAM: comment + like damage ×2.
  ARROWS: gift damage ×1.5.
- **🛢️ Defenders' SORTIE vs `SHIELD` x3** — a sortie (boiling oil
  + gate sally) strikes periodically once the wall is cracked, and
  chat can summon one with `SORTIE` (wall ≤90%, timer running, 20s
  cooldown). Three distinct `SHIELD` comments hold the line and the
  ram surges −3% wall; letting it expire repairs the wall +6%.
- **📯 `RALLY` x3 comeback** — opens once per siege after a
  repair/rout slump (wall mended 7.5%+ back above its low) or when
  time is nearly out against a high wall. Three distinct `RALLY`
  comments: −10% wall, +5s on the timer.
- **🚩 GOLDEN BANNER / `BANNER`** — every 5th gift raises a banner;
  first `BANNER` claims −6% wall and +3 reinforcements.
- **🏆 Siege Crew XP** — Recruit → Spearman → Sergeant → Captain →
  Warlord (0/10/25/50/100 XP), persisted in localStorage
  (`047-great-sieges-siege-crew`); reset clears it.
- Depth words do nothing during the results screen; gift damage
  sent then is banked (cap 30%) into the next city's wall, and
  drums/banners carry over. Breach-before-timer tie still wins.

## The loop

City intro (name + wall strength) → siege phase with continuous
damage from chat → wall breach → victory march / results screen →
next city with +25% wall strength. Campaign cycles through
Stonekeep, Emberfort, Highwall, Dunmaris, Thornwick, then repeats
with ever-stronger walls.

## Win / lose

- **Win:** wall integrity reaches 0% — breach, victory march,
  next city.
- **Lose:** the siege timer expires with the wall still standing —
  defenders hold, siege fails, next city anyway.
- **Tie:** wall hits 0% exactly as the timer expires = win
  (breach is checked before timer expiry in the same tick).

## Edge cases

- **Empty room:** the army idles in camp, the wall takes slow
  ambient damage (0.15%/s) so progress is visible, and the siege
  timer stays paused until the first soldier joins.
- **Spam:** comment damage is per-viewer rate-limited (2s);
  like damage is batched per second.
- **Disconnect:** siege state freezes and resumes on reconnect.
- **Damage leaderboard:** every damage source is credited to the
  viewer who caused it; top 5 shown with name + photo.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: city list and
order, wall strength per city (+25%), siege timer, results-screen
length, comment/like/gift damage values, comment cooldown, share
reinforcements, ambient damage, soldier cap, auto-advance.

## How to test

```bash
bash tests/run-all.sh 047-great-sieges
node tests/depth-047.mjs   # depth systems proof + screenshots
```

Or open `http://127.0.0.1:8901/games/047-great-sieges/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/047-great-sieges.json`)

Covers: `JOIN` (two soldiers), a shout comment (ram-push tick),
likes (ram-strike damage), small / medium / large gifts (arrow
volley, catapult, ram charge), share (+3 reinforcements), follow
(officer), more likes and large gifts — enough total damage to
breach the wall, so the harness sees the victory results screen.

## Judgment calls

- **Siege timer is 20s in the test default** (`siegeTimerMs:
  20000`) so the harness can see breach or defeat; the real stream
  value is 5 minutes (prompt suggests 4–6 min) — set it there.
  Results screen is 6s in test (real 20s).
- **Gift damage values** were not stated on the source page, so
  small 4% / medium 10% / large 20% are suggested defaults,
  exposed as settings.
- **Large gift job:** the prompt offers "battering-ram charge or
  trebuchet" — this build uses the ram charge (with the trebuchet
  shown as a siege machine in the scene); there is no setting to
  flip because both are the same −20% strike, only the label
  differs.
- **Share reinforcements** are cosmetic NPC soldiers labelled
  "Ally" (the sharer's name is in the feed line); they count in
  the soldier total.

## Deviation from the prompt

The prompt recommends Unity/Godot for a stylised-3D siege. This
build is **CSS-drawn stand-ins**: a stone wall with towers and
gate, siege machines (ram, catapult, trebuchet as emoji), and
photo-badge soldiers in ranks — no external assets, works fully
offline.
