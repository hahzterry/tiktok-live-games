# 120 · Mya's Driving School — Licence Review

Original comment-judging show in a studied TikTok LIVE format (mechanics only;
all characters, names, lines and art are original). Viewers comment a driving
confession, Mya the cat instructor reads it aloud, a personalised licence card
slides up, and a rubber stamp slams the verdict. The card is the screenshot
reward. 1080×1920, OBS/TikTok LIVE Studio browser source, simulated events by
default (`?sim=1` dev panel); real events plug in via `../../docs/CONNECTOR.md`.

## How to play

- **Comment** any driving confession → you join the queue (position toast;
  same user + same text deduped, queue capped at 30).
- Every ~12s (SETTINGS `verdictEveryMs`; a backlog speeds judging up toward a
  5.2s floor) Mya picks the front driver and reads the fixed script:
  *"[user] says: [comment]. [reaction]. [VERDICT]! [joke/advice]."*
  Speech bubble/subtitle always on screen; **🗣 Voice** toggle enables
  speechSynthesis TTS (off until clicked, browser autoplay rules).
- The cream **PAWSVILLE DRIVER LICENCE** card slides up: avatar, name,
  generated licence number, funny vehicle class (Class S Shopping Cart,
  Turbo Tricycle…), DOB/expiry, quoted confession, cursive signature — then
  the diagonal stamp slams with shake + thud.
- **Follow** = welcome + queue priority. **Share** = fast pass (jumps queue).
  **Likes** = confetti + honks every 1,000.
- **Gifts**: rose/small = priority next + petal burst; medium = golden licence
  card frame; large = instant next verdict + fireworks. Biggest total gifter
  fills the framed **TOP DONATOR / STUDENT OF THE MONTH** poster
  ("Your name here!" until then). Boosts bank if you gift/share before
  commenting.
- **Locations rotate** every 3 minutes or 6 verdicts: Pawsville Driving
  School → Ghostly Manor Garage → Sunken Reef Driving Range → Molten Volcano
  Test Track → Neon Tokyo Drift School → Snowy Mountain Pass Academy. Each
  re-skins backdrop, floor, palette, sign, nameplate and particles.
- Idle 45s → attract mode: rotating CTAs + ghost-typed example confessions.

## Verdict engine

Keyword scoring of the comment. Safe words (seatbelt, speed limit, mirrors,
signal, yield, safely…) push up; chaos words (crash, run over, drunk,
sideways, school zone, texting, "200 mph"…) push down. Score maps to
APPROVED (≥3) · LEARNER'S PERMIT (1–2) · RETAKE THE TEST (−1…−2) ·
DENIED (−3…−4) · BANNED FROM THE ROAD (≤−5). Neutral/off-topic/compliment
comments (score 0) get a forced funny verdict (learner/retake by name hash).
4 original reaction + 4 joke lines per tier, seeded variety. Mya's expression
(pleased/shocked/horrified), Felix's thumbs up/down and the stamp colour
follow the tier; banned gets a sad trombone, approved a fanfare.

## Streamer controls / settings

Buttons: ⏭ Next driver (force), 📍 Next location, 🔊 sound, 🗣 voice, ↺ reset.
Query params: `?sim=1` simulator, `?clean=1` hides streamer row + session
strip for clean OBS capture, `?verdict=<ms>` pick interval, `?theme=<ms>`
rotation interval, `?attract=<ms>` idle delay. Verdict counts, donator totals
and current location persist in localStorage (7 days); reset clears them.
Session strip shows verdicts / approved / banned / waiting / likes.

Cast: Mya (instructor, cap + blazer + glasses, mouth animates while reading,
stamp paw raised on card), Tilly the nervous turtle student (L plate, steering
wheel, sweat drops), Felix the cool fox examiner (sunglasses, clipboard).

## Depth pass (chat systems)
- **🖋️ Ink charge:** STAMP pumps (+6), confessions (+3), gifts
  (+6/+10/+14 by tier), likes (+1 per 10), follows/shares (+5) raise it.
  At 60–99 STAMP claims the GOLDEN STAMP: queue priority 80 + golden
  licence card (banked if you have not confessed yet). At 100 unspent
  the INK BURSTS: next verdict delayed, location progress halved
  (floored at 0) — verdict counts, queue, paid boosts and donator
  totals are never touched.
- **😺/😾 GENTLE vs STRICT vote:** first to 3 distinct, switchable, 45s.
  GENTLE = verdict score +1, judging x1.15 slower; STRICT = score −1,
  judging x0.7 faster.
- **🛞 SKID hazard:** 3 distinct chanting SKID (or a periodic skid while
  drivers wait) vs STEADY x3 in 8s (+10 ink, front driver golden) or it
  bites (ink −15 floored, next verdict delayed). Judging pauses mid-skid.
- **🔁 RETEST comeback:** opens at 4+ waiting, RETEST x3 lifts the
  back-of-queue driver to priority 90 + golden, once per location.
- **🛞 GOLDWHEEL:** a golden steering wheel to claim every 5 gifts —
  priority 90 + golden card + shield vs the next ink burst/skid bite.
- **🏆 Driving Crew XP ranks** (Learner → Head Instructor) in the one
  48px depth strip, persisted in localStorage; reset clears them.
  Depth words exact-match before confession enqueue and none is a
  safe/chaos scoring keyword, so a depth word never queues, is never
  read aloud and never gets a verdict by itself.
- Proof: `node tests/depth-120.mjs` (46 checks), screenshots
  `tests/screenshots/depth/120-*.png`. Scene height unchanged 1357px
  (1311px with the 2-line flavour banner — both states before/after).
