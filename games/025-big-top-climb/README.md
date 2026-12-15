# Big Top Climb — TikTok LIVE Game

First-person circus parkour: the streamer jumps drum to drum toward the
glowing exit while the brass band plays. When a viewer stops the music the
whole world drains to grey and the Hush Clown comes for you.

## How to play (viewers)

- **🎁 Gift (100+ coins, medium or large)** — stops the music, turns the
  world grey and summons the Hush Clown. The stopper's name is announced
  on screen. Per-viewer cooldown 60s, global cooldown 20s — one user
  can't chain stops, and stops can't fire constantly.
- **🎁 Any gift while the music is stopped** — restarts the band and
  drives the clown away. Medium gifts banish the clown a little longer,
  large gifts longer still.
- **🎁 Small gift (< 100 coins) while the music plays** — +2 to the music
  meter, thank-you shout-out; it does not stop the music.
- **❤️ Likes** — build the music meter (batched); when it fills while
  the music is stopped, the band restarts.
- **💬 Comment containing "music"** — +5 to the music meter
  (`SETTINGS.commentCountsTowardMeter` / `musicKeyword`).
- **Follow** — +5 beats to the music meter.
- **Share / Join** — shout-outs only.

## Depth systems (exact-word chat commands, case-insensitive)

- **BOUNCE** — trampoline charge builds from comments (+3), likes
  (batch/10, cap 25), small/restart gifts (+8), follows (+8), shares
  (+5) and music-stop gifts (+4). At 60+ BOUNCE springs the player
  +2 drums (capped before the exit), delays an active clown by 3s and
  earns +10 applause. Letting charge hit 100 pops the drumskin:
  charge lost, knocked back a drum, -10 applause.
- **LEAP / CREEP** — switchable pace vote (tie = normal). LEAP leading:
  applause trickles in and jumps pay +10, but silent-drum slip chance
  rises x1.6 and the clown ticks x1.3. CREEP leading: clown ticks
  x0.6, slip chance x0.4, jumps pay +2.
- **HUSH vs ENCORE x3** — HUSH (20s cooldown, chaos tally) shushes the
  band: -20 bounce, music meter wiped, active clown hurries 2s.
  3 distinct ENCOREs break the hush: +30 bounce, +20 meter (can
  restart the band), +15 applause.
- **NET x3** — after a fall that doesn't end the run, a 10s safety-net
  window opens (each NET extends it 3s). 3 distinct viewers restore
  the lost life and drum, +20 applause.
- **PRIZE** — every 5th gift drops a prize drum. PRIZE claims it:
  +1 life (or +50 applause if lives are full) and +30 bounce.
- **Circus Crew XP** — Roustabout -> Juggler (10) -> Acrobat (25) ->
  Ringmaster (50) -> Big Top Legend (100). Normal comments +1, first
  vote +2, shares +3, music-stop gifts +3, follows/small gifts/ENCORE
  +5, BOUNCE/NET +10, PRIZE +15, band-restart gifts 5/10/20 by tier.
  Top crew and top chaos (music stoppers + HUSHers) show in state.

Commands are exact-word only ("bounce please" is a normal comment),
no-op when nothing is active (no XP), duplicates never double-count,
and reset() clears all depth state. Proof: `node tests/depth-025.mjs`.

## The loop

Band plays → streamer jumps drum to drum (JUMP button or Spacebar) →
viewer stops the music → screen desaturates, clown appears at the top of
the frame and advances on an ~8s countdown → chat restarts the music
(gifts / likes / "music" comments) before the countdown ends, or the
clown pushes the player off a drum → reach the glowing exit to win the
run → next run is longer (more drums) and the clown countdown is shorter.

## Lives, falling, losing

- **3 lives per run** (`SETTINGS.livesPerRun`). Falling costs a life and
  restarts from the last drum.
- Jumping while the music is stopped is risky: a 25% slip chance
  (`SETTINGS.slipChanceStopped`) — the silent drums are slippery.
- If the clown's countdown reaches zero, the clown pushes the player
  off: one life lost, band resumes. Lose all 3 lives and the run resets.

## Streamer controls

JUMP button (or Spacebar) advances one drum. Edit the `SETTINGS` object
at the top of `game.js`: music-stop gift threshold and cooldowns
(global default 20s), clown countdown length and per-run shortening,
lives per run, base drum count + growth per run, like/comment/follow
contributions to the music-restart meter, music track selection, and
clown scare intensity (`full` / `mild` — mild drops the dissonant sting
and giggle).

## Audio

Upbeat circus band loop (WebAudio synth melody, no audio files), drum
boings on jumps, dissonant sting + giggle when the music stops, clown
footsteps implied by the countdown, fanfare at the exit.

## Edge cases

- Music-stop global cooldown (20s) and per-user cooldown (60s); a
  second stop gift inside the window is refused with a feed note.
- Empty room: music never stops on its own; the streamer can jump the
  whole course alone.
- Disconnect: the countdown and jumps pause; on reconnect the player
  resumes on the last safe drum with the band playing (progress saved
  to local storage for up to 10 minutes).

## How to test

```bash
bash tests/run-all.sh 025-big-top-climb
```

Or open `http://127.0.0.1:8901/games/025-big-top-climb/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/025-big-top-climb.json`)

Covers: join, a "music" comment, likes (music meter), a medium gift
(stops the music, spawns the clown), more likes, a small gift while
stopped (restarts the band), a large gift inside the global cooldown
(refused — cooldown respected), follow, share, and a plain comment.

## Judgment calls (decided for this build)

- The prompt left the exact "stop the music" input unstated. Default:
  any gift of 100+ coins (medium tier and up) stops the music; the
  threshold is `SETTINGS.musicStopMinCoins`.
- One gift tier does two opposite jobs (stop vs restart) depending on
  state: a gift while the music plays and meets the threshold stops it;
  any gift while the music is stopped restarts it. No tier is assigned
  both jobs at the same time.
- No join keyword — the streamer plays, chat controls the music threat.
- Clown countdown ~8s, shortening 1s per completed run (floor 4s).
