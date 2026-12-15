# Counter Rush — TikTok LIVE Game

A cartoon food-shop counter: viewers queue with their photo, gifts
become food orders on the rail, and two cooks walk to their stations
and make each order live with a progress ring. Clear the queue and
earn coins and stars before the lunch-rush timer ends.

## How to play (viewers)

- **Any comment joins the queue** (first comment = join). Typing
  `order` re-joins a viewer who left.
- **🎁 Gift places an order ticket** on the counter rail:
  small = one simple item, medium = a combo, large = a 3-item
  feast that takes longer but pays triple the combo. If the gifter
  is not queued and the queue is not empty, the order goes to the
  next customer in line (they eat, the gifter gets top-customer
  credit); if the queue is empty, the gifter joins it.
- **❤️ Likes** — +1 rush energy each; at 100 the cooks enter a
  10-second rush mode and cook 2× faster.
- **🔁 Share** — a new NPC customer joins the queue.
- **➕ Follow** — jump to the front of the queue, once per shift.
- **Join** — appear at the back of the queue automatically.

### Depth commands (exact word, case-insensitive)

Comments, likes, gifts, shares and follows also heat the **🔥 sizzle
meter** and earn **Counter Crew XP** (ranks: Counter Newbie → Counter
Regular → Taste Tester → Sous Chef → Head Chef, persisted in
localStorage across sessions). Depth words never join the queue.

- **`SIZZLE`** — call it while the meter is at **60–99**: free sides
  for everyone queued (+5 coins each) and cooking orders jump ahead.
  Let it hit **100** unspent and the batch burns: −15 coins and
  cooking orders knocked back half.
- **`EXPRESS` / `GOURMET`** — vote the kitchen style (switchable,
  tie = house style). EXPRESS leading: cooks 1.4× faster, −1⭐ per
  serve. GOURMET leading: cooks 0.75×, +50% coins and +1⭐ per serve.
- **`FLARE` / `VENT`** — a grease flare hits periodically (first at
  ~30 s into the shift, then every ~45 s; `FLARE` can also summon one
  early, 20 s cooldown). Smoke slows cooks to half speed until three
  different viewers type **`VENT`** (+10 saved-batch coins), or it
  blows over after 15 s.
- **`SECOND`** — when 4+ customers are stranded unserved, a SECOND
  HELPING rescue opens (once per shift): three different viewers
  typing `SECOND` move the three longest-waiting stranded customers
  to the front with a free order each.
- **`TICKET`** — every 5th gift drops a golden ticket (max 3
  waiting); first `TICKET` claims +30 coins and the front of the
  queue.

## The loop

Shift-based (5 minutes, test default 60 s), then a 20-second
results screen (test: 6 s), then the next shift starts
automatically. Loop: customers queue → gift places an order ticket
on the rail → a cook walks to the station, cooks with a progress
ring (time scales with order size) → the finished dish slides to
the customer, who eats it and leaves happy → coins and stars
awarded (stars from wait time: ≤10 s = 5⭐, ≤20 s = 4⭐, ≤35 s = 3⭐,
≤60 s = 2⭐, else 1⭐). The order rail caps at 12 tickets — further
gifts wait in a "waiting orders" list and are added as space frees.
Shift score = coins + stars; the top-ordering viewer is named Top
Customer and the fastest-cooked order is highlighted.

## Themes

Three shop themes, selectable in settings (or auto-rotating per
shift): **British chippy** (Chips / Fish + Chips / Fish + Chips +
Peas & Curry), **Thai tea bar** (Milk Tea / Tea + Toast / Tea +
Toast + Egg Tart), **Döner & pide house** (Döner Wrap / Döner +
Ayran / Döner + Pide + Baklava). Themes change the menu items,
cook outfits and counter props, not the core loop.

## Win / lose

- **Shift ends** when the timer expires, or early if the shop is
  overwhelmed: **10 waiting customers unserved** ends the shift
  with a sad-trombone results screen.
- **Empty room**: NPC customers drift in on a slow timer so the
  cooks always have something to make; no fail state from an empty
  queue.
- **Disconnect**: the shift timer and cook animations pause and
  resume on reconnect.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: shop theme
(`chippy` / `tea` / `doner`) and auto-rotate, shift length, cook
speed and rush-mode multiplier, order cook times per tier, queue
cap and overwhelmed threshold, coins per order and star
thresholds, auto-start next shift, NPC arrival rate.

## How to test

```bash
bash tests/run-all.sh 033-counter-rush
node tests/depth-033.mjs   # depth systems proof (33 checks) + screenshots
```

Or open `http://127.0.0.1:8901/games/033-counter-rush/?sim=1`
and use the simulator panel.

## Test sequence (`tests/sequences/033-counter-rush.json`)

Covers: join, comment-join, small / medium / large gifts (one
simple item, combo, feast), likes (rush energy builds), share
(NPC customer), follow (front-jump), a second `order` comment,
and finally ten more joiners — pushing waiting-unserved customers
to the 10-person threshold so the harness also sees the
overwhelmed early shift end. The short 60 s test shift would end
on its own timer as well.

## Judgment calls (decided for this build)

- **Shift length is 60 seconds** (`SETTINGS.shiftLengthMs: 60000`)
  — deliberately short so the test harness can trigger a shift end.
  For a real live stream, set it to `5 * 60 * 1000` (5 minutes).
  Cook times are 4/7/11 s in test (real stream: 8/14/22 s).
- **"Waiting unserved"** means a queued customer with no order
  currently waiting or cooking for them and no completed order
  this shift — that is the count compared against the 10-person
  overwhelmed threshold.
- **Gift from a non-queued viewer** goes to the next customer in
  line, exactly as the prompt states; the gifter keeps the
  top-customer credit for the coins.
- **Theme switching** is a setting, not a mid-shift event: the
  theme applies to the whole shift and (with auto-rotate on)
  changes at the next shift.

## Deviation from the prompt

The prompt calls for a cartoon 3D shop interior (Unity/Godot).
This build is a **2D canvas shop**: menu board, themed props and
stations, two cooks with progress rings, counter, and a snaking
customer queue — plus a DOM order rail with real ticket rows
(viewer photo, items, coins, live cook %) — all CSS/canvas-drawn,
no external assets, fully offline.
