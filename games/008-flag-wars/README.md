# Flag Wars — TikTok LIVE Game

A world-map war: viewers claim a country, gifts send its armies, flags spread
across the map until one country conquers the world.

## How to play (viewers)

- **Flag parade** starts when three viewers send supported country names or flags in 20 seconds. Repeat your own country for double reinforcements during the 15-second parade. The normal repeat cooldown applies.

- **Comment a country name or flag emoji** (e.g. `Brazil`, `🇯🇵`, `USA`) to join
  that country's team. Your soldier spawns on the map under your flag.
  Commenting another country switches sides (30s cooldown). Repeat comments
  from a joined viewer add +1 soldier, max 1 per 10s.
- **❤️ Like** — likes count per country; every 100 likes = +1 territory push
  on a random border.
- **🎁 Gift small (1–99 coins)** — squad of 5 soldiers.
- **🎁 Gift medium 100–299 coins** — 1 tank (worth ~10 soldiers) + an
  immediate border push.
- **🎁 Gift medium 300–499 coins** — ✈️ plane airstrike: strips 15 soldiers
  from the strongest enemy and clears one of its border regions to neutral.
- **🎁 Gift large (500+ coins)** — 🚀 missile: captures one enemy region
  outright.
- **Follow** — +1 soldier for your country. **Share** — flag wave + 1 soldier.
- **Join** — welcome only.

## Depth systems (commands intercept before country parsing)

- **🎯 BOUNTY** — a sole leader holding 3+ regions carries a bounty
  (10 soldiers, +5 per extra region, cap 40). Stealing any leader region
  pays the bounty to the thief. A large-gift missile from a non-leader
  hunts the leader's capital first, so the bounty is always contestable.
  The leader's capital tile shows 🎯.
- **🛡️ FORTIFY** — a joined viewer shields their capital (or first owned
  region) for 60s: it absorbs the next capture attempt (border push, tank,
  missile, airstrike clear). One shield at a time; 40s country cooldown
  after it drops. `FORTIFY Brazil` joins Brazil first, then fortifies.
- **📣 RALLY** — joined viewers add +25 morale to their country (10s
  per-viewer cooldown). At 100 morale the country SURGES: 2 forced border
  captures, morale resets.
- **🌿 GUERRILLA** — while a bounty leader exists, underdogs (2+ regions
  behind the leader) get +3 bonus soldiers on join and on every
  soldier-granting gift.
- **🕊️ PEACE** — 5 distinct viewers voting PEACE within 60s triggers a
  20s ceasefire: no region can change hands (tank pushes and captures are
  blocked; a missile converts to +15 recruits instead of being wasted).
  75s cooldown before the next ceasefire can trigger.

All five show live in the depth strip under the leaderboard. Normal
country/flag comments are unchanged; RALLY/FORTIFY/PEACE never spawn the
unknown-country hint. Knobs live in `SETTINGS` (bounty*, fortify*,
rally*, guerrillaBonus, peace*/ceasefire*).

## Rounds

10-minute rounds (default). A country wins by holding 100% of the map, or by
holding the most territory when the timer ends. Tie at timer end: the country
with more soldiers on the field wins; an exact tie is a shared victory.
Victory screen shows the winning flag, top 3 contributing viewers, and
territory percentages; 15s break, then the map resets and a new round starts.

## Map simplification (documented)

A real detailed world map cannot ship offline in this build. The map is a
recognisable abstract world: **24 labelled regions connected by land and sea routes** arranged roughly
geographically (Americas left, Europe/Africa centre, Asia/Australia right).
18 playable countries start owning their home regions; 6 regions
(Alaska, Greenland, Peru, Kenya, Indonesia, Chile) start **neutral grey**
and can be captured by any army. Each region flips to its conqueror's
flag colour as it is taken.

## Empty room / caps

- No viewers: AI skirmishes between the two largest countries keep the map
  moving (starts after 20s with no human event, every 5s).
- One country is capped at 200 soldiers (configurable) so a single whale
  cannot end a round in 30s.
- Unknown country text shows "not a country — try your flag!" once per
  viewer and spawns nothing.
- Disconnect freezes the map timer; it resumes on reconnect.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: round length, break
length, gift-tier → soldier/tank/plane/missile mapping, like → territory
value, country name/alias list (add nicknames + common misspellings),
side-switch cooldown, neutral-region behaviour, soldier cap, mute
(`TikLive.audio.setMuted(true)` from the `?sim=1` panel).

## How to test

```bash
bash tests/run-all.sh 008-flag-wars
```

Or open `http://127.0.0.1:8901/games/008-flag-wars/?sim=1` and use the
simulator panel (inject comments, gifts, run the demo sequence).

**Timer-end path:** a 10-minute round cannot be waited out in the harness,
so `?round=N` overrides the round length in seconds at boot. Verify manually:
open `.../games/008-flag-wars/?round=20&sim=1`, run the demo sequence, and
watch the leading country get declared winner when the timer hits 0.

## Test sequence (`tests/sequences/008-flag-wars.json`)

Covers: flag-emoji join (🇧🇷), name join (Canada, Japan, USA, France, India),
likes, a small gift (soldiers), a medium gift (tank), a medium 350-coin gift
(plane airstrike), a large gift (missile capture), share + follow, and an
unknown-country comment ("Atlantis") that spawns nothing. The harness
asserts game state changes after the sequence.

## Art (presentation redo)

Each region tile is a canvas scene: terrain (snow/desert/jungle/savanna/
island/mountain/forest), a landmark (pyramid, tower, torii, pagoda, domes,
windmill, volcano, igloo, soccer ball, …), trees, a waving hand-drawn flag
per country on a pole, and soldier characters (general with cap/medal on the
capital, count grows with the owner's army; grey guard + white "?" flag on
neutral regions). The map backdrop is an ocean chart with continent masses,
animated sea routes, drifting clouds and a compass rose. Gifts animate:
parachute squad (small), tank drive-by (medium), plane + bomb (medium 300+),
missile arc with smoke trail (large); captures burst with a flag-plant
bounce; victory rains confetti. All original canvas art, no external
assets; mechanics unchanged.
