# Love Stage — TikTok LIVE Game

A glossy TV dating-show studio: viewers join the audience as
characters with their photo and name, two volunteers take the date
seats, and the audience decides the date's fate with likes and
hearts.

## How to play (viewers)

- **Any comment** — seats you in the studio audience (40 visible
  characters, the rest counted as "+N in the audience"). Other
  comments sometimes appear as a speech bubble above a random
  audience member.
- **Comment `DATE` or `ME`** — volunteers for a date seat. The two
  longest-waiting volunteers take the seats, one per seat; the
  "next up" queue is visible. A viewer who just finished a date
  cannot re-volunteer for the next two dates.
- **❤️ Likes** — +1 to the match meter each (batched); the meter
  decays slowly, so the audience must keep engaging.
- **🎁 Small gift** — +5 match, floating heart burst.
- **🎁 Medium gift** — serenade, +20 match.
- **🎁 Large gift** — rose shower, +40 match, roses fall on the
  couple.
- **🔁 Share** — +5 match. **➕ Follow** — +5 match and the
  follower's audience character waves.
- **Join** — takes an audience seat silently.

## Depth pass (2026-12-15)

One compact 48px strip under the header (scene grew 1462→1485px, not shrunk):

- **Cupid Spark + `KISS`** — comments (+3, per-viewer 5s), likes, gifts,
  shares and follows charge the spark. `KISS` at 60–99 fires Cupid's arrow
  (+15 match); hitting 100 unspent is an **Awkward Silence** (−12 match).
  Bonuses earned between dates bank into the next date's starting meter.
- **`CANDLE` / `KARAOKE` vibe vote** — first side to 3 votes sets the vibe
  for 45s: candlelit slows match-meter decay, karaoke doubles likes.
- **The Ex Walks In** — periodic hazard during a date (also chat-summoned
  with `EX`, 20s cooldown) drains the meter; `DOOR` ×3 distinct viewers
  shows the ex out (+5 match). Uncountered in 15s: −10 match.
- **`CHANCE` ×3 comeback** — when the meter fades to 20 or below, three
  distinct `CHANCE` comments give the couple a second chance (+12 match,
  once per date).
- **Golden Rose** — every 5th gift drops one; first `ROSE` claims +10 match.
- **Cupid Crew ranks** — XP for comments/votes/gifts/saves and for the
  daters themselves; Audience Guest → Matchmaker → Cupid → Love Guru →
  Legend of Love, persisted in localStorage.

Depth words are exact-match only (`kiss please` stays a normal comment) and
never collide with `DATE`/`ME`. Also fixed: a lone `DATE` volunteer was
consumed by `pickDaters` before a pair existed, so no date could ever start;
the volunteer now stays queued until a second arrives.
Proof: `node tests/depth-040.mjs` — 34/34, screenshots
`tests/screenshots/depth/040-{idle,feature,ex,chance,flood,phone}.png`.

## The loop

Two volunteers take the seats → 5s intro (spotlight, names shown;
3s in the test default) → the date plays out with a question card
every 30s (every dateLength/3 in test timing) → timer ends, verdict
announced → 10s intermission (8s test default) showing the result
and the next pair → next date.

## Verdicts

- **Meter > 50%** — MATCH. The pair gets a couple badge and goes
  on the Wall of Love; both viewers climb the most-matched
  leaderboard.
- **Meter 25–50%** — "just friends".
- **Meter < 25%** — "no spark"; the pair leaves and two new daters
  are picked.
- A meter landing exactly on a threshold counts as the higher
  verdict (50 = MATCH, 25 = just friends).

## Edge cases

- **Gift cap** — gift meter gains are capped at +40 per 5s, so one
  whale cannot force every verdict.
- **Empty seats** — with fewer than 2 volunteers the seats stay
  empty and the show displays "type DATE to take a seat". The
  `npcDemoDaters` setting (default off) can demo one date with NPCs.
- **Disconnect** — the date timer pauses and the meter freezes;
  both resume on reconnect.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: date duration,
intro/intermission lengths, volunteer words, match-meter values and
decay, gift values and the per-5s gift cap, verdict thresholds,
re-volunteer cooldown, audience cap, Wall of Love size, question
list, NPC demo daters.

## How to test

```bash
bash tests/run-all.sh 040-love-stage
```

Or open `http://127.0.0.1:8901/games/040-love-stage/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/040-love-stage.json`)

Covers: join, audience comment, `DATE` and `ME` volunteering (two
longest-waiting take the seats), likes (meter), small / medium /
large gifts (heart, serenade, rose shower), share, follow (meter +
wave), a speech-bubble comment, and more likes. The harness asserts
meter, daters, volunteers, audience and gift counters change; the
short test date (20s) also reaches a verdict within the sequence
window.

## Judgment calls

- **Date length is 20s in the test default** (`dateLengthMs:
  20000`) so the harness can see a full date + verdict; the real
  stream value is 90s — set it there. Intro is 3s (real 5s) and
  intermission 8s (real 10s) for the same reason. Question cards
  are derived as dateLength/3, so they stay every 30s at 90s.
- **Heart gift +10 vs small gift +5:** the event shape carries
  only a coin tier, never a gift name, so a Heart gift cannot be
  distinguished from any other small gift. All small gifts give
  +5 (the `smallGiftMeter` setting); set it to 10 if the streamer
  wants every small gift to count as a Heart.

## Deviation from the prompt

The prompt recommends Unity/Godot for 3D studio characters. This
build is a **full canvas studio scene**: neon heart arch with bulbs,
curtains, spotlights, two tufted armchairs with detailed daters
(faces, formal outfits, meter-driven expressions — awkward to
heart-eyes; photo when provided), a host with microphone, candlelit
table with a filling meter heart, raked audience rows with the real
front-row viewers clapping/waving, serenade musician, rose showers
and heart particles — no external assets, works fully offline.
