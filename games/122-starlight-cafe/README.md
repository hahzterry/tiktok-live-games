# 122 — Starlight Café (Gigi Live!)

VTuber-host café stage. Gigi is a VRM avatar (vpuppr-style puppet) rendered
in-browser with three.js + @pixiv/three-vrm (vendored in `lib/`, MIT).
She reads chat, takes requests, and reacts to gifts with her band:
Mochi 🐱 (cat barista), Bolt 🤖 (robot DJ), Fern 🐸 (frog drummer),
Professor Hoot 🦉 (fortune owl).

## Play
- `?sim=1` — self-demo (sample chat/gifts + mock host transcripts), $0.
- Comments: `SONG` `DANCE` `JOKE` `FORTUNE` `ORDER`, keyword reactions,
  free chat read aloud (throttled, engine profanity gate applies).
- Gifts: small = Mochi + hearts · medium (100+) = band + dance ·
  large (500+) = full band + numbered VIP fan card + party.
- Likes fill the star meter → 25s ENCORE dance party.
- Avatar button / `?avatar=<url>` loads any `.vrm` (default Godette, CC-BY —
  see `assets/CREDITS.md`). WebGL/VRM failure falls back to a 2D Gigi.

## Voice (AssemblyAI)
Default is mock mode: simulated host transcripts + Web Speech TTS, no cost,
no key. Real AssemblyAI needs a tiny token-minting backend — the API key
must never ship in the page:
1. Backend: `POST https://token.assemblyai.com/v1/token` with
   `Authorization: <key>`, body `{expires_in_seconds:600, product:"stt"|"tts"}`,
   return `{token}` (or `{sttToken, ttsToken}`) as JSON with CORS enabled.
2. Open the game with `?voiceToken=https://your-host/token`
   (persisted to localStorage), toggle 🗣 Voice / 🎙 Mic on.
- STT: `wss://streaming.assemblyai.com/v3/ws` PCM16 16kHz, Turn messages;
  host speech triggers songs/dances/fortunes or Gigi repeats + reacts.
- TTS: `wss://tts.us.assemblyai.com/v1/ws` Generate/Flush, PCM24k playback,
  lip-sync synced to spoken duration. Falls back to Web Speech on any error.
- Pricing Dec 2026 (verify before enabling): STT $0.30/hr of session-open
  time (idle counts — mic off when not speaking), TTS $15/1M chars,
  $50 free credit no card. No paid call happens until a token endpoint is
  configured AND voice/mic is toggled on.

## Deep pass (2026-12-13, local, not pushed)
- Request queue (🎟 NEXT UP ticker, max 6, one performance per ~5s) for
  SONG/DANCE/JOKE/FORTUNE/ORDER; every 3rd song = setlist vote (comment
  1/2, 14s, one vote each, live bars).
- Duet/karaoke meter on songs: chat SING/🎤 + likes fill it in 24s,
  karaoke lyric highlight, full = harmony bonus + star meter.
- Tip jar goals (500/1,500/4,000/10,000 coins) → golden-hour stage +
  full band; gift combo chains (gifts within 9s, ×N banner, ×5 bonus).
- Regulars/loyalty persisted: points for chat/gifts/follows/mini wins,
  levels New Star → Regular → Star Regular → Café Legend, level-up
  celebration, welcome-back, top-regular shoutout, VIP card shows level.
- Mini-games (comment GAME or 🎲 button, rotate): Guess the Number
  (Hoot, higher/lower), Finish the Lyric, Order Rush (type the emoji
  order back). Winner +25 regular points.
- Stage themes (🎨 button / THEME [sakura|neon|winter|golden|starlight]):
  sky/curtains/props (petals, snow, neon signs) + avatar rim lighting,
  persisted. Story chapters (Doors Open → Rush Hour → Star Moment →
  Grand Finale) advance with activity; cast banter when idle.
- Viewer PFP walk-ins on join/follow/gift (photo head or initial disc,
  name tag, wave). Fortune = daily-seeded + lucky color/item; ORDER =
  rarity (Classic/Rare/Secret Menu) + menu collection x/8 persisted.
- Avatar: smoothed pose transitions, new gestures (heart/clap/shrug/
  think/mic/sleepy), gaze wander, wink, camera choreography (song dolly
  sway, close-up mode), spin easing fixed.
- Sound: 🔊 toggle = synth café-jazz loop (WebAudio, no files) + SFX
  (gift chime, win arpeggio, vote tick, drum). Default off.
- Accessibility: CC button cycles caption size/contrast, aria-live
  subtitles, prefers-reduced-motion cuts particles. Keys: T theme,
  G mini-game, S sound, C captions.
- Flood readability: speech dedupe, feed capped at 3, queue ticker
  truncates, vote/mini cards mutually exclusive with queue performances.

## Pass 3 deep (2026-12-13, local, not pushed)
Weak fixes: vote/mini/board cards moved to left column (Gigi torso clear),
chat feed to right rail (off her hair), menu board below engine legend,
walk-ins parade on stage floor right of TikTok chat column with labels
above heads (front FX canvas), jazz rebuilt (swing eighths, walking bass,
ride-cymbal noise, ii-V-I-vi 7th voicings, comping, melody, delay room,
voice ducking).
New: 12 more songs (24 total) + genre requests (SONG JAZZ/POP/BALLAD/DANCE);
cast solos/duets (SOLO/DUET MOCHI|BOLT|FERN|HOOT, spotlight scale+lift);
seasonal events auto by date + SEASON cycle (Holiday/Sakura/Summer Soda/
Spooky/Golden Week); achievements/badges (10, persisted, +10 pts) and
daily visit streaks; RAID welcome (crew walk-ins, confetti, badge);
FINALE 10s countdown -> encore + leaderboard; gift-unlocked accessories
(bow/flower/shades/crown/halo, OUTFIT swaps, persisted); PHOTO mode
(3-2-1, flash, dated frame caption); BOARD leaderboard top-5 with badges/
streaks; POLL chat polls beyond songs (drink/MVP/theme/encore/solo, winner
acts); voice queue polish (stale free-chat dropped, headline preempts,
per-speaker pitch, jazz ducking). Buttons/keys: Photo P, Board B, Finale F.
AssemblyAI still $0 mock/Web Speech default; live path untested, no key.

## Pass 4 deep (2026-12-13, local, not pushed)
Weak fixes (measured geometry): cast chips -> right-rail 2x2 grid (MVP strip
no longer sits on them; event chip below MVP, queue capped clear of feed);
countdown -> backdrop card over the menu board (Mochi fully clear; id
renamed `sc-cd` because the engine layout arbitrator treated `-count` as a
stat blocker and shoved the legend/MVP stack onto Gigi's face); feed
narrower/further right/denser (off the hair bun under camera punch);
prompt back to one designed line (beat engine 40px rule); encore banner
compact; badge float moved to centre lane.
New: 🔥 HYPE meter (chat/likes/gifts/games build it, decays ~0.9/s;
Chill/Warm/HYPE ×2/SUPERSTAR ×3 regular-points multiplier, chip in tip
row, spotlights/string-lights/audience react); 🔗 Word Chain mini-game
(4th rotation, cooperative chain of 8, team bonus, best chain persisted;
`GAME CHAIN|GUESS|LYRIC|ORDER` force-picks a mini); 💌 dedications
(`SONG FOR name`, queue ticker shows 💌, badge) + song-by-title requests
(`SONG latte`); 🌟 SPOTLIGHT fan moment (recent chatter, walk-in, +15 pts,
badge, blow-kiss avatar action); ❓ HELP command card (HELP/MENU, key H);
🎁 CLAIM daily +20 pts (persisted per regular, hype-multiplied);
cast/stage life (Mochi whiskers/tail/blink/cup steam, Bolt spinning
turntable + speaker rings, Fern cymbal, Hoot spellbook page turns,
string lights, audience phone torches). Keys: H help, L spotlight.
AssemblyAI still $0 mock/Web Speech default; live path untested, no key.

## Pass 5 depth (2026-12-15, local, not pushed)
New systems (exact-match depth words intercepted before feed/vote/mini/
duet/command handling — never queued, never in feed, never read aloud;
checked against all commands + 24 song titles, "SONG electric" still
title-requests): 🥛 FROTH charge (chat +3, gifts +6/+10/+14, likes
+1/10, follow/share +5, join +1, FROTH pumps +6 below 60; claim
60–99 = queue jump front-or-banked +15 star +25 duet; 100 unclaimed =
BOIL-OVER, star halved floored at 10, queue/tip/regulars safe);
🎻 ACOUSTIC / 🎹 SYNTH first-to-3 switchable show-mood vote 45s
(acoustic star ×1.25 + queue gap ×1.15, synth star ×0.85 + gap ×0.7);
💨 STEAM LEAK hazard (HISS ×3 chant or periodic ~45s, queue paused 8s,
VENT ×3 seals it +10 charge + front request golden, expiry −15
charge/hype floored); ↩ REFILL ×3 lifts back-of-queue requester to
front golden, once per rush, re-armed by finale or queue drain;
🫘 GOLDEN BEAN every 5 gifts, BEAN claims boil-over shield + queue
jump; 🎬 backstage Crew XP (depth verbs only — vote 2, vent 5,
froth/refill 10, bean 15; ranks Froth Rookie → Barista Buddy →
Stagehand → Show Runner → Café Producer, persisted; distinct from
regulars loyalty/badges which already cover chat/gift points).
One 48px depth strip under the prompt (stage/avatar unshrunk).
VIP/MVP fix (measured flood): header was 490px (engine button sizing
inflated controls, tip row wrapped), legend y500–551, MVP y561–620,
VIP card y457–902 = 774×59px overlap with MVP hiding the fan name.
Header rows restored to designed size (369px, legend y379–430, MVP
y440–499), VIP is now a compact banner at top 706 below queue ticker
(y696–917 measured, 0px overlap with MVP/legend/queue), side-shifted
right when a vote/mini/board/help card is up; event chip to right
rail under cast, feed below it, subtitle clamped to 3 lines clear of
prompt/strip, walk-ins parade lower so labels clear the strip.
Proof: tests/depth-122.mjs, screenshots tests/screenshots/depth/122-*.png.
AssemblyAI still $0 mock/Web Speech default; live path untested, no key.
