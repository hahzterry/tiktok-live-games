# Santa's House — TikTok LIVE Game

A talking Santa in his cosy Christmas house: viewers line up as children,
sit on his lap, tell their Christmas wish, and get a present. No
competitive objective, no win/lose — an endless session with a "wishes
granted tonight" counter and an optional session goal; the streamer ends
it manually.

> **Deviation, documented:** there is no video or photo-real Santa.
> Santa, the children, the room and the sleigh are CSS-drawn stylised
> figures (emoji-based, same approach as the batch-2 Dance Stage
> deviation, where video assets were replaced with CSS stand-ins).
> Santa's voice is the streamer's; scripted Santa answers exist but are
> OFF by default.

## How to play (viewers)

- **💬 Comment (any text)** — joins the line as a child. Your comment
  text IS your Christmas wish. Show queue order on screen.
- **🎁 Gift (100–499 coins)** — skips the line: the gifter moves to the
  front (or joins at the front with a ⭐ LINE SKIP badge).
- **🎁 Gift (500+ coins)** — reindeer sleigh ride: a cutscene of the
  gifter riding the sleigh with Santa across the night sky.
- **🎁 Small gift (< 100 coins)** — thank-you shout-out only.
- **❤️ Like** — puts the viewer on Santa's Nice List (visible panel).
- **➕ Follow** — joins the line with a 🆕 NEW FOLLOWER badge.
- **Share / Join** — shout-outs only.

### Depth commands (exact-word chat, case-insensitive)

Anything else is a normal wish comment ("hoho please" joins the line).

- **HOHO** (or HO HO HO) — the jingle meter charges from comments (+3),
  follows/small gifts (+8), line-skip gifts (+4), sleigh gifts (+18) and
  like batches (up to +25). At 60+ HOHO spends it: Santa's big laugh
  grants the wish on his lap and seats the next child. Let it hit 100
  unspent and it backfires — the reindeer startle and the line shuffles.
- **COZY / QUICK** — pace vote for the current child (switchable, tie =
  auto quick-wishes rule). QUICK forces 20s visits, COZY forces the full
  visit even with a long line. Votes reset when the visit ends.
- **NAUGHTY** — chaos: coal in the stocking freezes new Nice List
  entries (20s cooldown; line-skip gifters and NAUGHTY callers tally as
  chaos). **WARM ×3** distinct viewers (hot cocoa) melts it.
- **PATIENT ×3** — when a line-skip bumps the longest-waiting child
  behind someone, three distinct PATIENT hearts restore them to the
  front with a 💛 PATIENT PICK badge. No bumped child = no-op.
- **STOCKING** — every 5 wishes granted drops a golden stocking; claim
  it for a 🌟 GOLDEN present for the child on Santa's lap, +30 jingle
  (careful claiming at 70+ — backfire!) and elf XP.
- **Elf XP ranks** — Wish Maker → Elf Helper (10) → Reindeer Friend
  (25) → Head Elf (50) → Santa Legend (100), earned from wishes, votes,
  WARM/PATIENT hearts, HOHO, STOCKING, follows and gifts. Top elf shows
  in the depth strip under the hero.

## The loop

Viewer joins the line → waits in the visible queue → sits on Santa's
lap → wish shown large at the bottom → Santa answers (streamer speaks
as Santa, or taps SANTA ANSWERS for a scripted reply) → present given
(random from the present list) → viewer leaves, next child sits down.
Gifters skip the line or take a sleigh ride. Each lap visit is 30–60s
(45s default, auto-advance); if the queue passes ~10, quick-wishes
mode switches visits to 20s.

## Queue, spam, limits

- One user, one queue slot: a repeat comment updates that viewer's
  wish text instead of re-queueing them.
- Queue limit 30; extras are counted in the feed, never silently
  dropped into a second slot. Only the first 8 in line are shown as
  photo circles; the rest are counted ("+N more children in line…").
- Nice List caps at 12 names, newest first.

## Streamer controls

GIVE PRESENT & NEXT CHILD advances the visit by hand; SANTA ANSWERS
triggers the next scripted reply (only when
`SETTINGS.scriptedAnswers` is on — off by default). Edit the
`SETTINGS` object at the top of `game.js`: visit length + quick-wishes
mode, gift thresholds for line-skip and sleigh ride, Nice List rules
(likes needed, list size), queue limit + overflow, scripted answers
on/off and the reply set, present variety, music volume.

## Audio

Warm Christmas carol phrase (WebAudio synth loop, no audio files),
fireplace crackle implied by the flickering fire, sleigh bells on the
ride, jolly chime when a present is given.

## Edge cases

- Empty room: Santa idles by the fire with a "comment to join the
  line" prompt.
- Disconnect: the queue persists across a short reconnect (saved to
  local storage for up to 10 minutes); the visit timer pauses while
  disconnected.

## How to test

```bash
bash tests/run-all.sh 026-santas-house
```

Or open `http://127.0.0.1:8901/games/026-santas-house/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/026-santas-house.json`)

Covers: join, three comments (three children in line, wishes shown),
a like (Nice List), a small gift (thank-you), a medium gift (line
skip to the front), a large gift (sleigh-ride cutscene), follow (joins
with new-follower badge), and a share.

## Judgment calls (decided for this build)

- Join action was unstated: any comment joins the queue; the comment
  text is the Christmas wish.
- No video/photo-real Santa — CSS-drawn stylised figures (see deviation
  note above).
- Scripted Santa answers OFF by default; Santa's voice is the
  streamer's. The SANTA ANSWERS button triggers a scripted reply only
  when the setting is on.
- Medium gifts (100–499) skip the line; large gifts (500+) take the
  sleigh ride. Small gifts are a thank-you only.
