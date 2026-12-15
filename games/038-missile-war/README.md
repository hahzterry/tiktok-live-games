# Missile War — TikTok LIVE Game

Two castles on opposing hills at dusk. Viewers join a team, taps
fire missiles, and gifts launch bombs, super attacks and nuclear
strikes until one castle falls.

## How to play (viewers)

- **💬 Comment RED or BLUE** — joins that team. One team per viewer
  per match; **switching teams resets your accumulated contribution**
  (stated on screen in the feed when it happens).
- **❤️ Like / tap** — fires one small missile from your castle at
  the enemy (5 damage). Per-viewer rate limit: 1 missile per second;
  faster taps from the same viewer are dropped. A viewer who taps
  before joining is auto-assigned to the smaller team.
- **🎁 Gift small** — bomb, 50 damage, small explosion.
- **🎁 Gift medium** — super attack, 150 damage + a 5-second fire
  effect on the enemy castle.
- **🎁 Gift large** — nuclear strike, 400 damage + screen shake +
  mushroom cloud + 3s fallout that blocks the enemy team's attacks.
  Nukes rate-limited to 1 per 5s per team.
- **🔁 Share** — 5-missile volley (25 damage total).
- **➕ Follow** — +25 reinforcement missile.
- **Join event** — auto-assigns to the smaller team, no damage.

## Depth systems (chat-driven, exact-match keywords)

One compact strip under the HP header tracks all of these; none of the
keywords collide with RED/BLUE, and "salvo please" stays a normal comment.

- **🚀 Arsenal meter + SALVO** — every comment (+3, 5s per-viewer
  cooldown, join words included), like (+1 per 10, cap 25), gift
  (+8/+12/+18 by tier), share (+5) and follow (+8) charges a shared
  arsenal. At **60–99, SALVO** fires a mega-missile from the caller's
  castle worth the meter in damage. At **100 unspent the magazine
  BACKFIRES**: the pusher's own castle takes 40 damage. Fallout blocks
  a SALVO without spending the charge.
- **🏰 SIEGE / ⚡ BLITZ doctrine vote** — votes are switchable; the
  **3rd vote for a side switches the doctrine** and resets the ballot.
  SIEGE: gift bombs/supers/nukes +25% damage. BLITZ: tap missiles
  +60% (5 → 8).
- **🌪️ Ember storm vs SHIELD ×3** — a storm sweeps the valley every
  ~45–60s (or chat summons one with **STORM**, 20s cooldown): tap
  missiles are blown off course for half damage for 15s unless three
  distinct viewers raise **SHIELD**.
- **🧱 REBUILD ×3 comeback** — a castle trailing by 250+ HP opens a
  rebuild; three distinct viewers restore **+150 HP**, once per match.
- **🏆 Golden warhead** — every 5th gift vaults one (max 3 pending);
  first **WARHEAD** launches it from the claimer's castle for 120
  damage.
- **War Crew ranks/XP** — Recruit → Gunner → Bombardier → Siege
  Captain → Warlord (10/25/50/100 XP), persisted in localStorage
  across reloads and rematches; RESET MATCH clears it. XP: comment
  +1, first vote +2, share +3, shield +5, follow/small gift +5,
  medium gift +8, SALVO/REBUILD +10, WARHEAD +15, large gift +20.

Depth state (charge, votes, mode, storm, rebuild, warheads, crew)
resets per rematch except crew XP and pending warheads. Proof:
`node tests/depth-038.mjs` (36 checks) + screenshots
`tests/screenshots/depth/038-{idle,feature,flood,phone}.png`.

## The loop

Viewers join → taps and gifts fire arcing projectiles across the
valley → impacts explode with floating damage numbers → castle HP
bars drop, with visible damage states (**cracks at 66%, fire at
33%**) → a castle falls. Victory screen lasts 20s, then an
automatic rematch starts with the same teams (RESET MATCH clears
teams too). **Last stand:** a castle below 25% HP fires taps at
+50% damage.

## Ties, timers and edge cases

- **Simultaneous destruction** — when a castle hits 0 HP there is
  an 800ms grace window so a same-volley counter-kill can still
  land. If both fall, the one with more HP remaining wins; a perfect
  tie goes to a **30s sudden-death round, double damage**, both
  castles rebuilt at 100 HP.
- **Match timer** — 60s in this test build (see below); at expiry
  the higher-HP castle wins, a tie goes to sudden death.
- **Projectile cap ~60** — beyond it, excess damage is applied
  straight to the castle as a floating number instead of a sprite.
- **Empty room** — a castle with 0 members still takes damage, with
  a "waiting for defenders" banner showing.
- **Disconnect** — HP, timer and projectiles freeze; the engine
  queues live events and replays them on reconnect.

## HUD

Both HP bars with numbers, match timer, team member counts,
damage-per-minute per team, top-attackers strip, join words always
visible in the header and footer.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: team words,
names and colours, castle HP, every damage value, tap rate limit,
match timer length, last-stand on/off, sudden-death rules, nuke
cooldown and fallout length, auto-rematch on/off. On screen: RESET
MATCH button.

## How to test

```bash
bash tests/run-all.sh 038-missile-war
```

Or open `http://127.0.0.1:8901/games/038-missile-war/?sim=1`
and use the simulator panel.

## Test sequence (`tests/sequences/038-missile-war.json`)

Covers: join by comment (`RED`, `BLUE`, `RED!`), a like missile,
a second like from the same viewer 300ms later (rate-limited —
dropped), a like from the other team, small gift (bomb, auto-assigns
the gifter to the smaller team), medium gift (super + fire), share
(5-missile volley), follow (+25 reinforcement), large gift (nuke +
shake + mushroom + fallout), a plain comment (no effect), a team
switch (contribution reset), and a final like that lands inside the
nuke fallout window (blocked). The harness asserts game state
changes after the sequence (HP, teams, missiles fired, damage).

## Judgment calls (decided for this build)

- **Match timer is 60 seconds** (`SETTINGS.matchLengthMs: 60000`)
  — deliberately short so the test harness can reach an expiry.
  For a real live stream, set it to `10 * 60 * 1000` (10 minutes,
  the prompt's suggested default).
- **Team words default to RED / BLUE** (the prompt's suggested
  default; themed words like DRAGON / WOLF are a settings change).
- **Gift-givers auto-assign** to the smaller team, like first-time
  tappers do — the prompt only states auto-assign for taps/likes,
  but a gift needs a team to fire from, and silently dropping a
  paid gift would be worse.
- **Nuke rate limit blocks the nuke** (no damage, feed note) when
  a team nukes again within 5s — the prompt's rate limit, applied
  strictly.
- **Fallout blocks all of the enemy team's attacks** for 3s
  (missiles, volleys, reinforcements), not just the next volley —
  "blocks the enemy's next volley" read as a 3-second suppression
  window; blocked attacks are counted and shown in the feed.
- **Last stand applies to tap missiles and share volleys**
  (missile-class attacks), not to gift bombs/supers/nukes.

## Deviation from the prompt

The prompt suggests Unity/Godot 3D castles. This build is a
**CSS/canvas 2D stand-in**: chunky cartoon castles with battlements,
towers and flags drawn on canvas, on opposing hills with a valley
and river between them. All damage states, arcs, explosions and the
mushroom cloud are canvas-drawn — no external assets, works offline.
