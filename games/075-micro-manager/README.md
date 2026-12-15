# Micro Manager — TikTok LIVE Game

A real-life office game: the streamer races a deadline to finish a
boring task (typing a report, sorting papers, filing forms — from an
editable list) while viewer gifts play the worst micro-managers.
**Gifts are my boss — interrupt me!** There is no join keyword:
viewers participate through gifts, comments and likes, and their
name + photo appear on interruption cards ("Sarah is now your
manager") and in the top-interrupter list.

## Win / lose

- **Win** — task progress hits 100% before the deadline: a stamped
  **TASK DONE** results screen (time, interruptions survived, worst
  managers), then the next task.
- **Lose** — the deadline expires unfinished (**MISSED DEADLINE**),
  or the interruption meter maxes out: too many ignored pop-ups in a
  row triggers a **MANAGER MELTDOWN** that ends the run early
  (suggested default, threshold is a setting).

## Input → action table (suggested defaults — not stated on page)

| Input | Effect |
|---|---|
| Gift small (1–99) | 💬 "Quick question" pop-up — work pauses until the streamer clicks to answer |
| Gift medium (100–499) | 📅 Meeting request card blocking the desk — click to decline |
| Gift large (500+) | 🧑‍💼 THE MANAGER appears, demands a status update — click through 3 answers |
| Like (per 10) | 🎧 Focus boost: work runs 1.8× faster for a few seconds |
| Comment (any) | 🗒️ Sticky note on the desk (no direct effect; tick is a setting, off) |
| Share / Follow | 🎧 Focus boost |
| Join | Clock-in flash in the feed |

Every pop-up has a visible dismiss button and a patience bar. If
the patience runs out the interruption counts as **ignored** and
the meltdown meter rises; dismissing resets the streak. At most 2
pop-ups are open at once (suggested cap), the rest queue visibly
(max 5 pending), and one interruption per gifter per 10 seconds —
so the task stays finishable under a gift flood.

## Run loop

Setup (task shown, suggested 15s) → work against the deadline
(suggested 5 minutes) → results screen → next task rotates. Task
progress supports both tracking modes (setting): timed
auto-progress and/or the streamer tapping the **WORK!** button for
the real on-camera task (default: both). Work pauses while any
pop-up is open. The final stretch flashes the timer urgent with a
tick-tock — interruption frequency is viewer-driven, so the HUD
calls for gifts hardest then. Empty room: no interruptions, the
task finishes calmly.

## Edge cases

- **Spam** — likes batched, concurrent pop-up cap 2, queue cap 5,
  per-gifter 10s cooldown (repeat gifts inside it are noted, not
  stacked).
- **Empty room** — calm task, finishable with time to spare.
- **Fairness** — no pop-up without a close action; the dismiss
  button is always visible and full-width.
- **Disconnect** — deadline and patience clocks freeze; tasks
  done/failed and the task rotation persist.
- **Gift during setup/results** — the gifter is still crowned a
  manager in the feed and top-interrupter list; no pop-up opens
  outside the work phase.

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: task list, setup and
deadline length, work duration, progress mode (both/timed/manual),
WORK-tap value, gift→interruption mapping (titles, lines, patience,
clicks), concurrent/queue caps, meltdown threshold, focus boost.
On-screen: WORK! button and mute toggle.

## How to test

```bash
bash tests/run-all.sh 075-micro-manager
```

Or open `http://127.0.0.1:8901/games/075-micro-manager/?sim=1` —
click the dismiss buttons to survive interruptions.

## Test sequence (`tests/sequences/075-micro-manager.json`)

Join, sticky-note comments, likes (focus), small / medium / large
gifts (question, meeting, manager — third queues behind the cap),
share and follow focus boosts, more gifts, and a repeat gift inside
the per-gifter cooldown (no-op). Nobody clicks dismiss in the
harness, so pop-ups expire as ignored and the meltdown ending fires
inside the window — the screenshot shows the results screen.

## Judgment calls

- **No join keyword** is invented, per the prompt; the on-screen
  instruction is "Gifts are my boss — interrupt me!".
- **Gift mapping, caps and meltdown** are the prompt's suggested
  defaults, all editable settings.
- **Ignored pop-ups** auto-close when patience expires (otherwise
  one unclicked card would freeze the run forever); each expiry
  feeds the meltdown meter, which is how the suggested meltdown
  ending can happen.
- **Test scale**: setup 1.5s (real 15s), deadline 15s (real 5 min),
  pop-up patience 2.4–9s (real 8–20s), final warning 4s (real last
  minute) so the harness genuinely reaches an ending.

## Deviation from the prompt

The prompt frames the streamer's real camera as the main view. This
offline build is the **overlay itself**: a CSS/emoji office desk
with an animated worker, sticky notes and pop-up cards, meant to be
composited over the camera in OBS (or run standalone). No external
assets.

## Depth pass (chat systems)

One 48px strip between header and scene (scene height unchanged at
886px; header tightened to reclaim the footprint) tracks four chips:
coffee, work-style vote, context (storm/overtime/keycard/shield), and
top Office Crew rank. All depth words are exact-match comments, no-op
outside the work phase; a new task resets depth, crew XP persists.

- **☕ COFFEE charge** — plain chat (+3, 5s per-viewer), likes
  (+1/20, capped), accepted gifts (small +6 / medium +10 / large
  +14), shares/follows (+5) and `COFFEE` espresso taps (+6 under 60,
  5s per-viewer) charge the meter. At 60–99, `COFFEE` is a
  **deep-work sprint** for the claimer: +6% task progress, +3s on the
  deadline, focus boost. At 100 unspent the caffeine **crashes**:
  −4% progress, −2s, focus lost.
- **🗳️ FOCUS vs HUSTLE vote** — first to 3 distinct voters
  (switchable), 45s. FOCUS: likes charge coffee double and the focus
  boost runs 2.4× instead of 1.8×. HUSTLE: shares/follows charge
  coffee double and dismissing a manager grants +2% progress.
- **📧 REPLY-ALL STORM hazard** — periodic (50s in, then every 60s)
  or chat-spotted with `STORM` once 3+ office crew stand (20s
  cooldown). `MUTE` x3 distinct in 8s mutes the thread (+10 coffee,
  meltdown meter −1); expiry frays nerves (meltdown meter +1, which
  can end the run in a meltdown).
- **⏰ OVERTIME comeback** — once 4+ managers crowd the desk (active
  + queued) or the meltdown meter hits 2, `OVERTIME` x3 distinct
  buys +6s on the deadline, resets the meltdown meter and grants
  focus. Once per task.
- **✨ GOLDEN KEYCARD** — every 5 accepted gifts drops one; first
  `KEYCARD` claims it: instantly dismisses the oldest open
  interruption (or +4% progress if the desk is clear) and shields
  the desk from the next caffeine crash or reply-all storm penalty.
- **🏆 Office Crew XP** — Intern → Junior → Associate → Senior →
  Chief of Staff (0/10/25/50/100 XP), persisted in localStorage
  (`075-micro-manager-crew`). XP from chat, votes, mutes, claims,
  overtime, keycards, gifts, shares and follows.

Proof: `node tests/depth-075.mjs` (42 checks, screenshots in
`tests/screenshots/depth/075-*.png`).
