# Escort Caravan — TikTok LIVE Game

A treasure-caravan escort: the chat splits into blue **guards**
protecting 3 treasure carts and dark-red **bandits** ambushing them
on the road to the town gate. Guards win if at least one cart
reaches the gate; bandits win if every cart is looted first. Then a
results screen (top guard, top bandit, carts saved/lost) and a new
caravan sets out, with ambushes hitting harder each run.

## How to play (viewers)

- **💬 Comment `GUARD` or `1`** — join the guards beside the carts
  (+5 side points for picking). Repeat side comments +1 point each
  (2s per-viewer cooldown). Commenting the other side's word
  switches you.
- **💬 Comment `BANDIT` or `2`** — join the bandits at the roadside
  (same points). Any other comment from a sided viewer also adds
  +1 to their side.
- **❤️ Likes** — feed your side's meter: 50 likes = 10 side points
  (batched per side). Likes from viewers with no side don't count.
- **🎁 Gifts** — the gifter's side decides the job:
  - Guard gift: small = patch weakest cart +12 HP; medium = repair
    +25 HP and raise a shield; large = guard patrol, **all** carts
    +20 HP and a shield.
  - Bandit gift: small = arrow volley, 12 damage to the front cart;
    medium = roadblock (caravan crawls for 6s) + 22 damage;
    large = full ambush, 40 damage.
  - Gifts also add side points (5 / 15 / 30 by tier). A gifter with
    no side auto-joins the smaller side first.
- **🔁 Share** — +20 points to your side (auto-joins the smaller
  side if you haven't picked).
- **➕ Follow** — your first side pick counts double; if you already
  have a side, +10 points to it.
- **Join** — a traveller appears on the road (cosmetic).

### Depth words (exact-match chat commands, rolling phase only)

- **🐴 Momentum / `GALLOP`** — ordinary comments (+3, 5s per viewer),
  likes (+1 per 10, cap 25) and gifts (+8/+12/+18 by tier) charge
  momentum. At 60–99, `GALLOP` surges the caravan +8% of the road and
  patches the weakest cart +10 HP. At 100 unspent the horses
  **stampede**: front cart takes 10 damage and the caravan crawls 5s.
- **⚡ `SHORTCUT` / 🏔️ `HIGHROAD`** — route vote, first to 3 distinct
  voters (switchable), 45s: shortcut = speed ×1.6 but cart damage
  ×1.5; highroad = speed ×0.75 but cart damage halved.
- **🪨 `ROCKSLIDE` → `CLEAR` ×3** — a rockslide blocks the road every
  ~50s (or when chat summons `ROCKSLIDE`, 20s cooldown, after 5% of
  the road). Three distinct `CLEAR` comments within 12s shift the
  boulders (+3% road, weakest cart +10 HP); otherwise the front cart
  takes 20 and the caravan crawls 5s.
- **📯 `RALLY` ×3** — comeback, once per run: opens when a cart is
  looted or alive-cart HP drops to 40%. Three distinct `RALLY`
  comments regroup the caravan: every alive cart +25 HP, shield
  raised, +5% of the road.
- **🧲 `HORSESHOE`** — every 5th gift drops a Golden Horseshoe; first
  `HORSESHOE` claims it: every alive cart +15 HP, shield raised,
  +4% of the road.
- **🏆 Road Crew ranks** — participation XP (comments, votes, gifts,
  shares, follows, depth plays) persisted in localStorage:
  Trailhand → Outrider (10) → Road Warden (25) → Caravan Captain
  (50) → Gate Legend (100). The one-row strip under the header shows
  momentum, route vote, hazard/rally/horseshoe state and top crew.

## Side meters & thresholds

Each side has a vertical meter beside the road. Every 30 side
points it fires: guards raise a **shield** (blocks the next hit
entirely) and repair the weakest cart +15 HP; bandits launch an
**ambush** for 18 damage (+2 per run) on the front cart.

## The loop

Waiting (caravan loaded, AI guards/bandits on the road) → first
side pick starts the run → carts roll bottom-to-top toward the gate
→ repairs vs ambushes → last cart arrives or falls (or the soft
time cap hits: surviving cart HP decides) → results → next caravan
with players keeping their sides. Guards win ties: a cart arriving
in the same tick as a fatal ambush counts as arrived
(`guardsWinTies`).

## Edge cases

- **Empty room** — 2 AI guards + 2 AI bandits (marked 🤖) stand on
  the road; the run only starts once ≥1 real viewer picks a side.
  AI never scores or tops a leaderboard.
- **Spam** — 2s per-viewer comment cooldown; likes batch per side;
  gift effects play through the engine action queue.
- **Disconnect** — cart positions, HP and timers freeze; resume on
  reconnect.
- **Shield** — blocks one damage event completely, then drops.

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: side keywords, carts per
run, cart HP, caravan speed, run cap, meter threshold, gift
repair/damage per tier, points per input, likes-per-points,
auto-start next run, fighter cap, AI names.

## How to test

```bash
bash tests/run-all.sh 051-escort-caravan
```

Or open `http://127.0.0.1:8901/games/051-escort-caravan/?sim=1`.

## Test sequence (`tests/sequences/051-escort-caravan.json`)

Join, GUARD/BANDIT/1/2 side picks (run starts), 50 guard likes
(+10 pts), small bandit gift (arrow volley), medium bandit gift
(roadblock + damage), large guard gift (patrol repairs all carts +
shield), share (auto-join smaller side +20), follow then a doubled
GUARD pick, a plain comment, 50 bandit likes (ambush threshold
fires into the shield).

## Judgment calls

- **Keywords** `GUARD`/`1` and `BANDIT`/`2` are the prompt's
  suggested defaults (exact words not stated on the source page),
  exposed as settings.
- **Gift has two opposite jobs** (repair vs damage) decided by the
  gifter's side — the sensible default. `giftAppliesTo: 'opposite'`
  flips gifts into sabotage of the other side.
- **Test-friendly pace**: `caravanSpeedPctPerSec: 6` and
  `runCapMs: 60000` so the harness sees real progress; real stream
  values are 0.45 (≈3–5 min run) and 300000, noted in comments.
- **Side switching** is allowed by commenting the other word;
  points already earned stay with the player.
- **Difficulty**: ambush damage +2 per run instead of more carts,
  so the 3-cart HUD stays readable.

## Deviation from the prompt

The prompt suggests stylised 3D (Unity/Godot) with a side-tracking
camera. This build is a **CSS/emoji stand-in**: a vertical dusty
road with the gate at the top, emoji carts climbing it, photo-badge
guards/bandits on the flanks, and vertical side meters — no
external assets, works fully offline.
