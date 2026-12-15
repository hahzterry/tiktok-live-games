# Butter Slide — TikTok LIVE Game

Tilt a hot pan so a little block of butter slides into every corner. Chat
sends help or hazards, likes vote the tilt, and the butter melts the whole
time — coat all 4 corners before it is gone.

## How to play (viewers)

- **🎁 Gift, small tier** — a **butter pat**: fresh butter (+25, capped at
  100). See "Judgment calls" for the flip.
- **🎁 Gift, medium tier** — a **spatula**: nudges the butter toward the
  nearest uncoated corner. See "Judgment calls" for the flip.
- **🎁 Gift, large tier** — **ice cubes**: freezes the butter in place for
  4s (no sliding, no melting). Rate-limited: max one ice per 5s.
- **❤️ Likes** — batch into tilt votes toward the crowd's favourite
  direction (the direction most voted by comments; with no votes, likes
  tilt toward the nearest uncoated corner).
- **💬 Comment** — shout-out; a comment containing a direction word
  (`left` / `right` / `up` / `down`, or `west` / `east` / `north` /
  `south`) votes that direction for the crowd tilt.
- **➕ Follow** — small butter top-up (+10).
- **🔁 Share** — a small nudge toward the nearest uncoated corner.

## The loop

Fresh pan, one butter block. The streamer tilts the pan by dragging it or
with the arrow keys / WASD; likes add tilt in the crowd's direction. The
butter slides, melts, and coats any corner it touches. All 4 corners
coated = win + fanfare + next pan (smaller slide area, faster melt).
Butter melted away, pan overheated (100°), or timer out = pan lost, fresh
pan, same round. If the room goes quiet for 8s, the pan auto-tilts slowly
toward the nearest uncoated corner so the round still progresses.

## HUD

4 corner icons that light up gold when coated, butter amount bar, pan
temperature gauge (burns at 100°), round timer (90s default), last-gifter
ticker, and name tags on every sent item ("🧈 Ava — butter pat").

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: round timer, melt
rate (base + per-round + hot-pan multiplier), corner count, like → tilt
strength, gift → item mappings + tier thresholds, hazard rate limits
(ice / towel / water cooldowns), difficulty per round (pan shrink),
auto-tilt on/off and idle delay.

## How to test

```bash
bash tests/run-all.sh 021-butter-slide
```

Or open `http://127.0.0.1:8901/games/021-butter-slide/?sim=1`
and use the simulator panel.

## Test sequence (`tests/sequences/021-butter-slide.json`)

Covers: join, a direction-vote comment ("tilt left!"), likes (tilt
batch), a small gift (butter pat), a medium gift (spatula nudge), a
large gift (ice freeze), share (nudge), follow (butter top-up), and a
second direction-vote comment. The harness asserts game state changes
after the sequence (butter, totals, freeze state, crowd direction).

## Test checklist (manual)

- (a) Coating all 4 corners = win (overlay + fanfare + next round).
- (b) Ice gift freezes the butter, then it thaws and slides again.
- (c) Paper towel un-coats a corner (flip `midTierIsHelp` to `false`
  first, then send a medium gift after a corner is coated).
- (d) Spatula gift moves the butter toward an uncoated corner.
- (e) Timer ending without a win restarts the pan cleanly.

## Judgment calls (decided for this build)

The prompt assigns the **small tier to two opposite jobs** (butter pat =
help, water drops = hazard) and the **medium tier to two opposite jobs**
(spatula = help, paper towel = hazard). One tier cannot do both, so:

- **Small tier default = butter pat (help).** Water drops are not lost:
  set `SETTINGS.smallTierIsHelp = false` and small gifts become water
  drops (cool the pan −25°, leave an 8s wet patch that drags the slide).
- **Medium tier default = spatula (help).** Set
  `SETTINGS.midTierIsHelp = false` and medium gifts become paper towels
  (wipe the most recently coated corner clean).
- **Large tier had no job in the prompt: default = ice cubes**
  (hazard, 4s freeze, max one per 5s). Set
  `SETTINGS.largeTierItem = 'butter'` for a big butter pat (+40)
  instead.
- **Lose conditions** (prompt left them as suggested defaults):
  butter melts to zero, pan hits 100°, or the 90s timer runs out.
- **Share** had no job in the prompt: it gives a small nudge toward
  the nearest uncoated corner.
- **Like direction**: likes have no direction of their own, so they
  amplify the crowd-favourite direction voted by direction comments;
  with no votes they tilt toward the nearest uncoated corner.

## Depth pass (chat systems)

One compact strip under the hero (burner · sizzle · save · call · chef):

- **💬 `HOT` / `COOL`** — burner vote (exact word, resets each pan).
  Majority HOT: coat ×1.6 but melt ×1.4 and pan heats ×1.5. Majority
  COOL: melt ×0.6, pan heats ×0.5, coat ×0.75.
- **🍳 Sizzle charge → `FLIP`** — comments, direction votes, likes
  (capped +20/event), gifts (+8/+12/+18), follows/shares charge the
  sizzle. Comment `FLIP` at **70–89** for a golden flip: the butter
  lands in the nearest uncoated corner (+0.6 coat progress). At **90+**
  the flip splatters (butter −12). Hitting **100** unspent scorches the
  pan (+18°, butter −10, charge reset).
- **🆘 `SAVE` ×3** — comeback: while in danger (butter ≤25, pan ≥85°,
  or ≤15s left), 3 distinct viewers commenting `SAVE` rescue the pan
  (butter +20, pan −20°, +10s), once per pan.
- **🎯 Corner call** — comment `NW` / `NE` / `SW` / `SE` to call the
  next corner coated; correct callers get +12 XP and the pan gains
  butter (+4 each, capped +16). Calls clear when a corner coats.
- **👨‍🍳 Chef ranks** — helping earns XP (gifts 5/10/20, flip 10, save 6,
  votes/calls 2, comments 1): Dishwasher → Line Cook → Sous Chef →
  Head Chef → Butter Baron. Top chef shows in the strip.

Proof: `node tests/depth-021.mjs` (19 checks, screenshots in
`tests/screenshots/depth/021-*.png`).
