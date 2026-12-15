# AI Quiz Show — TikTok LIVE Game

A bright TV trivia studio: a host reads questions, the whole chat
answers A, B, C or D, fastest correct answers score most, and gifts
are jokers. Top scorer after the final question is crowned champion.

## How to play (viewers)

- **💬 Comment `A` / `B` / `C` / `D`** — answer the current question
  (case-insensitive; `A)`, `a.` and the full answer text also count).
  No join keyword: answering enters you. First answer per viewer per
  question counts; later answers are ignored.
- **🎁 Small gift** — 🃏 50/50 joker for the gifter; type `JOKER` to
  use it (two wrong options are eliminated).
- **🎁 Medium gift** — ⏱️ extra time for everyone (banked to the next
  question if gifted between questions — never dropped).
- **🎁 Large gift** — ✖️2 double points on the gifter's next correct
  answer.
- **❤️ Likes** — every 100 likes adds time to the answer timer.
- **➕ Follow** — one free 50/50 joker. **🔁 Share** — hype burst.
- **Join** — welcomed with the answer instructions.

Scoring: +100 per correct answer plus a speed bonus of up to +50 for
the fastest correct answers. Wrong answers score nothing; there is no
elimination. Tied leaders share the win by default
(`tieMode: 'suddenDeath'` adds a deciding question instead).

## Input → action table

| Input | Effect | Notes |
|---|---|---|
| Comment A/B/C/D | Answer current question | First per viewer counts |
| Comment `JOKER` | Use a held 50/50 | Eliminates two wrong options |
| Like (per 100) | +time on the answer timer | Batched |
| Gift small | 🃏 50/50 joker for gifter | `smallGiftJoker` flips it |
| Gift medium | ⏱️ +time for everyone | Banked between questions |
| Gift large | ✖️2 double next correct | `largeGiftJoker` flips it |
| Follow | Free 50/50 joker | |
| Share | Hype burst | Visual only |
| Join (room entry) | — | Answer prompt |

All values are suggested defaults (not stated on the source page)
and editable in `SETTINGS` at the top of `game.js`.

## The show loop

Intro card → host asks → 4 colour tiles (A green, B blue, C yellow,
D red) with live answer-distribution bars and avatar chips → timer
closes → correct tile flashes, fastest correct answerer named,
leaderboard updates → next question → champion ceremony with podium,
then a fresh game auto-starts. HUD: question number, countdown timer
+ bar, answer count, leader, top-5 leaderboard, studio feed.

Empty room: studio bots answer so the screen is never static, and
stand down the moment a real viewer answers (`botAnswers: false`
disables). Streamer keys: **Space** pause/resume, **N** skip to
reveal/next, **R** reset.

## Edge cases

- **Spam** — one answer per viewer per question; letter floods after
  the first are ignored with a feed note.
- **Gift between questions** — extra time banks to the next question;
  jokers are held until used.
- **50/50 on a public screen** — a private hint is impossible on
  stream, so eliminated letters are announced to the studio, credited
  to the holder. Using one after answering keeps it for later.
- **Tie** — shared win, or sudden-death question (`tieMode`).
- **Disconnect** — phase timers freeze; games-played count persists.

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: questions per game, answer
timer, points and speed bonus, joker gift mapping (swap
`smallGiftJoker`/`largeGiftJoker`), extra-time and like-bonus values,
tie mode, category filter, question shuffle, host voice on/off
(browser speechSynthesis, off by default), bots on/off. The question
bank itself (`QUESTIONS`, 32 original questions with categories) is
editable in the same file.

## Depth pass (audience meter, studio vote, static, rally, golden trophy, XP)

One 48px strip between header and scene (scene height unchanged at
1608px idle; header tightened to reclaim the footprint) shows the
audience meter, the studio vote, the current context (static/rally/
trophy/shield) and the top contestant rank. All depth words are
exact-match (case-insensitive) and are intercepted **before** `JOKER`/
answer parsing: a depth word is never treated as an answer, never
read aloud by the host, and never enters a new viewer as a contestant
by itself (only a successful `SPOTLIGHT`/`TROPHY` benefit does).
Inactive `QUIET`/`RALLY`/`TROPHY` are no-ops. Studio bots never
charge the meter or earn XP.

- **🔦 Audience meter / `SPOTLIGHT`** — chat including answers (+3,
  5s per-viewer gate) and `SPOTLIGHT` pumps (+6, 5s), likes (+1 per
  10 in a bucket, cap 10), gifts (+6/+10/+14 by tier), shares and
  follows (+5) charge it. At **60–99** `SPOTLIGHT` claims the
  spotlight: claimer **+75 pts and a 50/50 joker**. At **100**
  unspent a **static surge** trims every scorer by 25, floored at
  their last 100-pt milestone — never negative, nobody removed,
  banked progress milestones safe.
- **⚡ `SPEED` vs 🛟 `SAFETY` studio vote** — first to 3 distinct
  viewers, switchable, sets the studio for 45s. SPEED doubles the
  speed bonus (up to +100); SAFETY earns wrong answers a +25
  consolation (an armed double-next is kept).
- **📺 `STATIC` hazard / `QUIET` counter** — 3 distinct viewers
  chanting `STATIC` (or the periodic armed static once 3+ viewers
  have XP) starts an 8s hazard; `QUIET` ×3 distinct settles it
  (+10 meter). On expiry every held 50/50 shorts out by one and the
  meter drops 15; scores are safe.
- **🎺 `RALLY` comeback** — with 3+ human scorers and the weakest
  100+ pts behind the leader, `RALLY` ×3 distinct gives the locked
  weakest **+100 pts and a 50/50**. Once per game; re-arms when a
  new game starts.
- **🏆 Golden trophy** — every 5th gift drops one (max 3 pending);
  first `TROPHY` claims it: **+50 pts, double-next armed, and a
  shield** that absorbs the next surge or static bite.
- **🌟 Contestant XP ranks** — Audience → Regular → Contestant →
  Finalist → Champion (0/10/25/50/100 XP), persisted per viewer in
  localStorage (`091-ai-quiz-show-crew`). XP from chat, correct
  answers, votes, gifts, shares, follows and depth claims/counters.
  Reset clears crew and storage; a new game does not.

Depth proof: `node tests/depth-091.mjs` (boundaries 59/60/99/100,
vote effects, hazard counter/expiry/shield, rally + re-arm, golden
trophy, XP persistence, strip geometry/scene height,
depth-words-not-answers; screenshots in `tests/screenshots/depth/091-*.png`).

## How to test

```bash
bash tests/run-all.sh 091-ai-quiz-show
```

Or open `http://127.0.0.1:8901/games/091-ai-quiz-show/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/091-ai-quiz-show.json`)

Join, follow (free 50/50), share, small gift + `JOKER` use, correct
and wrong answers, a duplicate answer ignored, 100 likes adding
time, large gift arming double points, medium gift adding time in
Q2, the follow 50/50 used, full-answer-text answer in Q3 — ending in
the champion ceremony.

## Judgment calls

- **Join flow / scoring / joker mapping** are the prompt's suggested
  defaults as editable settings.
- **50/50 is public** (see Edge cases) — the only honest option on a
  shared screen.
- **Test scale**: 3 questions (real: 10), 3.2s answer timer (real:
  20s), 1.1s reveal (real: 5s+), medium gift +1s (real: +10s), 100
  likes +0.5s (real: +5s) so the harness plays a full game to the
  ceremony; real values are in the settings comments.
- **Deterministic question order** by default (`shuffleQuestions:
  true` for variety) so sequences and rehearsals are predictable.

## Deviation from the prompt

The prompt's "AI host" implies an external AI/TTS service. Per the
offline rule there is **no external AI API**: the host is a built-in
bank of 32 original questions (general / sport / music / science)
plus template host lines, with optional browser speechSynthesis
(`hostVoice`) for reading aloud. No network calls, fully offline.
