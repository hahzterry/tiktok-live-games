# Ocean Pump — TikTok LIVE Game

A first-person tropical cove: pump 10,000,000 litres dry with a hand pump
while the chat sends help — or a giant red Kraken. Reach 0 litres to win
the cove; a fresh 10-million-litre cove refills.

## How to play (viewers)

- **💬 Comment (any text)** — drops a floating buoy with your name into
  the cove. One buoy per viewer per 60 s.
- **💬 Comment "kraken" or 🦑** — summons the Kraken early (once a
  minute). A summoned Kraken must be harpooned by hand — banked harpoons
  do not cover it.
- **🎁 Gift — small**: alternates between two opposite jobs:
  1st small gift = a **drain pump** (extra pump for 20 s);
  2nd = **rain** (+50,000 litres); 3rd = drain pump again, and so on.
- **🎁 Gift — medium**: cycles in order — **pump boat** (pumps for 30 s)
  → **storm** (+200,000 litres) → **jail cage** (hand pump locked for
  10 s; gift pumps keep working) → pump boat again, and so on.
- **🎁 Gift — large, calm water**: alternates **whirlpool drain**
  (−250,000 litres at once) / **lucky wheel** spin, and banks one
  harpoon (see below).
- **🎁 Gift — large, Kraken countdown running**: a **harpoon** — drives
  the Kraken off immediately.
- **❤️ Like** — each like = +1 pumping power for 0.5 s.
- **Follow** — a splash bonus (−10,000 litres). **Share** — a wave
  animation. **Join** — welcome only.
- **💬 Comment "DIG"** — claim a revealed treasure chest (below).
- **💬 Comment "VENT"** — release pump pressure (below).
- **💬 Comment "EYE" / "TENTACLE" / "BELLY"** — hit the Kraken's weak
  spot while it is up (below).

## The Kraken

- Appears on a schedule: every 3–6 minutes at random, with a 60-second
  countdown ring on screen and a red banner.
- A **large gift during the countdown** is a harpoon and drives it off.
- If the countdown hits 0 with no harpoon, the Kraken splashes
  **+500,000 litres** back in and swims off — a setback, not a game
  over. The penalty applies exactly once per appearance.
- **Banked harpoons:** a large gift in calm water banks one harpoon
  (cap 3, shown at the top). When a *scheduled* Kraken surfaces while a
  harpoon is banked, it is spent automatically and the Kraken is driven
  off the moment it appears — no countdown, no penalty. A harpoon gift
  is never wasted on calm water.

## Depth systems

Five extra systems run on top of the gift loop; all five are shown live
in the depth strip under the litres counter, and the CTA line switches
to whichever command is live (DIG / VENT / weak spot).

- **🌊 Tide cycle (90 s):** LOW TIDE ×1.5 pump rate (30 s) → TIDE
  TURNING ×1.0 (30 s) → HIGH TIDE ×0.6 (30 s), then repeats. The
  multiplier applies to every pump (hand, likes, gift pumps, boat) and
  the water surface visibly rises/falls with the tide. Time gift pumps
  into low tide.
- **💰 Sunken treasure:** when the cove falls past 75% / 50% / 25% /
  10% litres remaining, a chest is revealed in the shallows for 45 s.
  First viewer to comment **DIG** claims it: −150,000 litres (1.5% of
  the cove), a golden buoy, +15 crew XP. Nobody digs in time and it
  sinks. One chest at a time; a second threshold crossed while one is
  showing queues the next chest.
- **💨 Pump pressure:** likes (+0.1 each, capped +10 per batch) and
  gifts (+8 small / +12 medium / +18 large) build pressure 0–100; it
  bleeds off at 1/s. Comment **VENT** at 75+ for the sweet-spot burst:
  pressure × 2,000 × 1.5 litres drained at once (≈225,000–297,000 L).
  Venting early wastes 15 pressure. Letting it hit 100 unvented
  **overheats** the pumps: half power for 8 s. The gauge sits right of
  the cove; the strip chip turns gold in the sweet spot.
- **⚓ Crew ranks:** every action earns crew XP — buoy comment +1,
  share +2, small/medium/large gift +5/+10/+20, follow +5, weak-spot
  hit +8, VENT +10, DIG +15, harpoon +20. Ranks: Deckhand → Sailor
  (10) → Bosun (30) → Captain (60) → Admiral (120), with a promotion
  callout. The strip shows the top crew member; ranks persist across
  coves and the win screen names the top crew.
- **🎯 Kraken weak spot:** while the Kraken is up, its weak spot
  rotates every 8 s between **EYE / TENTACLE / BELLY** (banner, strip
  chip and canvas pill all name it). Comment the right word: a hit
  (+5 s on the countdown, +8 XP); 3 hits drive the Kraken off with no
  large gift and drain −100,000 litres in its wake. A wrong word
  splashes +25,000 litres back in. One shot per viewer per 5 s. The
  large-gift harpoon and banked harpoons work exactly as before.

## Lucky wheel prizes

The wheel prize table is a setting in `game.js` (`wheelPrizes`,
weights are relative):

| Prize | Weight | Effect |
|---|---|---|
| Extra pump | 4 | An extra pump for 20 s |
| Instant drain | 3 | −100,000 litres at once |
| Golden buoy | 2 | Cosmetic: a golden buoy + golden-hour sky for 30 s |

## Jail, win, empty room

- Jail cages the hand pump only: base pumping and like power stop, but
  drain pumps, the pump boat and wheel pumps keep working, so the chat
  can still save a run during a Kraken countdown.
- 0 litres → win screen (cove time, top 3 helpers, top 3 saboteurs),
  then a fresh 10,000,000-litre cove.
- Empty room: the hand pump keeps working slowly, so litres always fall
  and a cove always finishes. The water level visibly drops as the
  counter falls.
- Disconnect freezes pumping; litres persist 5 minutes across reloads.

## Why one tier does two opposite jobs

The source page lists both help gifts (drain pump, pump boat,
whirlpool, lucky wheel, harpoon) and sabotage gifts (rain, storm, jail)
without assigning them to tiers, so one tier has to carry both sides —
the batch-1 pattern from Gold Magnet (007), where a medium gift
alternates lightning / jail. Alternating (small, large) and cycling
(medium) keeps both jobs firing, and the feed always names which job
just fired.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: starting litres,
pump rates, like → power value, gift-tier mapping and durations,
Kraken interval / countdown / penalty, lucky-wheel prize table, jail
duration, tide cycle length, treasure thresholds / DIG window / bonus,
pressure vent point / burst value / overheat length, weak-spot rotation
/ hits needed / miss splash, mute (`TikLive.audio.setMuted(true)` from
the `?sim=1` panel).

## How to test

```bash
bash tests/run-all.sh 012-ocean-pump
node tests/depth-012.mjs   # depth systems proof + screenshots
```

Or open `http://127.0.0.1:8901/games/012-ocean-pump/?sim=1` and use the
simulator panel.

**Win path:** `?litres=N` overrides the starting litres at boot, and
`?kraken=N` makes the first Kraken surface N seconds after load.
Verify manually: open `.../games/012-ocean-pump/?litres=30000&kraken=5&sim=1`,
run the demo sequence, and watch the Kraken appear, the harpoon drive
it off, litres hit 0, and the next cove refill.

## Test sequence (`tests/sequences/012-ocean-pump.json`)

Covers: join, first comment (named buoy), likes (pump boost), two small
gifts (drain pump, then rain — the alternation), three medium gifts
(pump boat, storm, jail cage — the full cycle), a large gift in calm
water (whirlpool + banked harpoon), a "kraken" comment (summon), a large
gift during the countdown (harpoon drives it off), share, and follow
(splash bonus). The harness asserts game state changes after the
sequence.
