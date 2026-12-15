# Animal Run — TikTok LIVE Game

A country race: viewers join a country by comment, and that country's gift
makes its animal sprint. First animal across the finish line wins.

## How to play (viewers)

- **Crowd relay** starts when three viewers send recognized country names or flags in 20 seconds. Every supported runner gets a 15-second speed bonus. Trailing runners gain more speed with distance from the leader. Predictions stay separate.

- **Comment a country name or flag emoji** (e.g. `Brazil`, `🇨🇦`, `Japan`)
  to join that country's team. Your name + photo show in the supporter strip
  under your country's lane, and your comment gives a small cheer burst.
  One country per viewer per race — switching countries mid-race is not
  allowed.
- **🎁 Gift (any)** — makes your country's animal sprint. Gift value sets
  sprint strength: small = short sprint, medium = long sprint, large =
  sprint + speed boost for 5s. 1s per-viewer cooldown.
- **❤️ Like** — small speed nudge; likes count per country, every 50 likes
  = a small hop forward.
- **Follow** — sprint for your country. **Share** — confetti on your
  animal. **Join** — welcome only.
- **🎯 `PICK Brazil` / `BET Japan`** — bet the winner before the leader
  hits 50% (then picks lock). Changeable until lock, doesn't join a
  country. Correct pick = +50 jockey points, shown on the results screen.
- **😮‍💨 `REST`** — your animal paces itself: +35 stamina, speed halved,
  20s lane cooldown.

## Depth systems

- **⚡ Stamina + drafting:** sprints cost stamina (small 12 / medium 22 /
  large 35) and a winded animal sprints weaker (down to 55%). Stamina
  regens 4/s — or 12/s plus a speed pull while **drafting** 8–90 units
  behind a rival. Bar + DRAFTING/WINDED tags on every lane.
- **🟤 Terrain:** mud at 30–45% of the track slows everyone to 65%
  (50% in rain), the hill at 60–75% to 80%. Bands drawn on the lanes.
- **🌦️ Weather rotates every race:** sunny (fast), rain (mud bites,
  stamina refills 1.5×), tailwind (+speed, drafting pulls harder),
  heatwave (stamina costs 1.5× — REST matters). `?weather=rain` forces
  the starting weather for testing.
- **🌪️ Second wind:** trailing the leader by 250+ units triggers a
  one-time surge, then gift sprints hit 1.5× and like-hops double while
  the gap stays that big — comebacks are real, runaways aren't safe.
- **🏇 Jockey ranks:** persistent viewer points (gift points, +50 correct
  pick, +20 winning supporter) climb 🐣 Rookie → 🏇 Pro (60) → ⭐ Star
  (150) → 👑 Legend (300); top jockey shown in the header strip.

## Races

Repeated short races on a fixed-length track: animals line up, race, one
wins, 10s results screen (winning country, top 3 gifters), then reset.
Races last 2–4 minutes depending on gift activity. A **championship tally**
(wins per country) is shown at the top and only resets when the streamer
resets it. If no gifts arrive for 60s, all animals jog forward slowly so a
race always finishes. In an empty room the animals jog and a race still
finishes.

## Country → animal list

Brazil 🐆 Jaguar · United States 🐎 Mustang · Canada 🫎 Moose ·
United Kingdom 🐶 Bulldog · France 🐓 Rooster · Germany 🐺 Wolf ·
Japan 🦊 Fox · Australia 🦘 Kangaroo · India 🐅 Tiger · Mexico 🐕 Coyote.
The full list is a setting in `game.js` — edit it to change animals.

## Lanes, ties, one-country races

- Visible lanes cap at 6; extra countries join as supporters of the lane
  with the fewest supporters, and their gifts sprint that lane's animal.
- Photo finish: the animal whose nose crosses first wins; animals crossing
  in the same tick are a dead heat and both countries are credited.
- One-country race: that country's animal races the clock against a par
  time (default 2:30, shown on screen).
- Unknown country text shows a one-time "try a country name or flag!" hint
  and creates no lane.
- Disconnect freezes positions; the race resumes on reconnect.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: country → animal list,
track length, gift-tier → sprint mapping, like → hop value, max visible
lanes, race auto-finish idle time, championship tally reset
(`TikLive.registerGame` reset, or the Reset button in the `?sim=1` panel),
mute (`TikLive.audio.setMuted(true)` from the `?sim=1` panel).

## How to test

```bash
bash tests/run-all.sh 010-animal-run
node tests/depth-010.mjs   # depth systems proof + screenshots
```

Or open `http://127.0.0.1:8901/games/010-animal-run/?sim=1` and use the
simulator panel.

**Win path:** `?track=N` overrides the track length in units at boot.
Verify manually: open `.../games/010-animal-run/?track=60&sim=1`, run the
demo sequence, and watch the first animal cross, the results screen, and
the next race resetting all animals to the start.

## Test sequence (`tests/sequences/010-animal-run.json`)

Covers: country join by name and by flag emoji, likes (hop threshold),
a small gift (sprint), a medium gift (long sprint), a large gift (sprint +
boost), share + follow, and an unknown-country comment ("Atlantis") that
creates no lane. The harness asserts game state changes after the sequence.
