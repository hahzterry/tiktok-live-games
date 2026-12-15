# Noche Latina — TikTok LIVE Game

A Latin dance club that runs all night: viewers dance bachata,
reggaetón, salsa and merengue as club-goers with their name and
photo, a dance-energy meter levels the club up, and gifts bring the
spotlight, the DJ shout-out, the singer and the king/queen of the
floor. No lose condition — each song crowns its top contributor,
then the most-voted style plays next.

## How to play (viewers)

- **💬 Any comment** — join the dance floor as a dancer (+1
  song-contribution point per comment, 2s cooldown).
- **💬 Comment a style** — `bachata`, `salsa`, `merengue` or
  `reggaeton` (accents optional) votes for the next song's style,
  one vote per viewer per song (changing your vote moves it), +2
  contribution points. Vote chips at the top show the tally live.
- **❤️ Likes** — every 25 likes = +1% dance energy (and +1
  contribution point for the liker).
- **🎁 Gifts** — club moments: small = 🔦 spotlight on your dancer
  (+10 pts, +2% energy); medium = 🎧 DJ shout-out + light show
  (+30 pts, +6%); large = 🎤 singer performance and you are crowned
  King/Queen of the floor on the spot (+80 pts, +12%).
- **🔁 Share** — +5% energy and +5 points.
- **➕ Follow** — join the floor in a glowing outfit (+5 points).
- **Join** — walk in through the club door (cosmetic).

## Energy & club levels

Energy starts at 35%, rises with chat activity, and decays slowly
to a 20% floor when the room is quiet. Milestones level the club
up with a light show: Warm-up → Caliente 🌶️ (45%) → Fiesta 🎉
(65%) → Fuego 🔥 (85%) → Leyenda 👑 (100%).

## The loop

Song plays in one of the four styles (dancers animate in
style-specific moves: bachata sway, salsa spin-step, merengue
march, reggaetón bounce) → votes collect → song ends → top
contributor is crowned King/Queen of the floor → next song plays
in the most-voted style (no votes = rotation continues).
Contribution points reset each song; the crown stays on display
until the next crowning.

## Depth systems (exact-word commands)

All depth words are exact-match only (`dale fuego` is a normal
comment; accents optional, so `APAGÓN` works), no-op while inactive,
and guarded out of the crowning phase. A one-row depth strip
(ritmo / vote / context / rank) sits below the header; the scene is
not shrunk.

- **🥁 RITMO + `DALE`** — `DALE` calls the beat (+6, 5s per-viewer),
  normal comments (+3, 5s per-viewer), likes (+1 per 10, capped +25)
  and gifts (small +8, medium +12, large +18) charge the ritmo. At
  60–99, `DALE` drops the beat for **+15 pts, +10% energy and the
  spotlight**. At 100 unspent the speakers **BLOW OUT** (−15% energy).
- **✨ `LUCES` vs 🥁 `TAMBOR` vote** — switchable, first to 3 sets
  the vibe for 45s. LUCES: likes raise energy at 13 per +1% instead
  of 25, and share/follow give +10 pts instead of +5. TAMBOR:
  comments give +3 pts instead of +1, style votes +4 instead of +2.
  A fresh vote can replace the active vibe.
- **🌑 APAGÓN + `VELA` ×3** — a blackout rolls in periodically
  (~50s, song phase, energy 55%+, 2+ dancers) or when chat summons
  it with `APAGON` (energy 40%+, 20s cooldown). Three distinct
  `VELA` comments in 8s relight the club (**+6% energy, +5 pts
  each**); if the timer expires first, energy crashes −15%.
- **🔥 `FUEGO` ×3 comeback** — when energy crashes to 30% or below,
  three distinct `FUEGO` comments reignite the floor (**+18%
  energy, +5 pts each**). Once per song; closes unused if energy
  recovers to 45% on its own.
- **🌹 ROSA DORADA + `ROSA`** — every 5th gift drops a golden rose;
  first `ROSA` claims **+20 pts, +8% energy, the spotlight and a
  shield** against the next energy penalty (blowout or apagón).
- **🌟 Bailador ranks** — XP from comments, votes, depth plays,
  gifts, shares and follows climbs Novato → Bailador → Salsero →
  Estrella → Leyenda, persisted in localStorage across songs and
  reloads. Ritmo/vote/hazard/fuego/rosa/shield reset each song.

Depth proof: `node tests/depth-053.mjs` (38 checks, screenshots
in `tests/screenshots/depth/053-*.png`).

## Edge cases

- **Empty room** — 6 AI house dancers (marked 🤖) keep the floor
  moving; energy decays to its 20% floor. AI never contributes,
  votes, or takes the crown.
- **Ties** — tied styles: the earlier-voted style plays; tied
  contributors: whoever reached the score first takes the crown.
- **Dancer cap** — 30 on screen; the rest appear in the scrolling
  floor roster and still score.
- **Spam** — comment points on a 2s cooldown, one style vote per
  viewer per song, gift moments queued one at a time.
- **Disconnect** — current song, dancers and votes are kept;
  timers freeze and resume on reconnect.

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: styles and song playlist,
song length, energy decay/floor, likes-per-energy, gift→moment
mapping, whether a large gift crowns instantly, king/queen rule
(top contributor vs biggest gifter), dancer cap, AI dancers.

## How to test

```bash
bash tests/run-all.sh 053-noche-latina
```

Or open `http://127.0.0.1:8901/games/053-noche-latina/?sim=1`.

## Test sequence (`tests/sequences/053-noche-latina.json`)

Join through the door, salsa/bachata/salsa/reggaeton votes (dancers
spawn), 75 likes (+3% energy), small gift (spotlight), medium gift
(DJ shout-out), large gift (singer + instant crown), share (+5%
energy), follow (glowing outfit), a merengue vote, 50 more likes.
The short test song length ends inside the harness window, so the
sequence also proves the song-end crowning and the voted next style.

## Judgment calls

- **Join keyword**: any comment joins (suggested default); style
  words double as votes.
- **Gift→moment mapping** (small/medium/large → spotlight / DJ /
  singer+crown) is the suggested default. `largeGiftCrowns: false`
  makes the large gift singer-only, leaving the crown to the
  song-end top contributor.
- **Contribution points** (comment 1, vote 2, like-batch 1, share/
  follow 5, gifts 10/30/80) decide the crown; `kingRule:
  'biggest-gifter'` switches to gift coins.
- **Test-friendly timing**: `songLengthMs: 12000` so the harness
  sees a crowning; real stream value is 150000 (2.5 min), noted in
  comments. Song titles are invented club tracks in settings —
  swap in the streamer's playlist.
- **Music** is not bundled (licensing); the streamer plays their
  own royalty-free/licensed Latin tracks over the browser source.

## Deviation from the prompt

The prompt suggests 3D club-goers (Unity/Godot) with style-specific
animation rigs and camera orbits. This build is **original canvas
art**: a neon Latin club (arched bottle alcoves, string lights,
faceted disco ball with rotating beams, pulsing speaker stacks,
palms) with a stage holding the DJ at his decks, the singer at her
mic stand and a throne for the crowned King/Queen, plus detailed
dancers (faces, hair, sequin dresses / guayaberas, name + points
pills) animated per style — bachata sway, salsa spin, merengue
march, reggaetón bounce — on a perspective LED floor, with
spotlight cones, music notes, hearts and confetti. No external
assets, works fully offline.
