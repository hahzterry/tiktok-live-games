# Country Rumble — TikTok LIVE Game

A country-versus-country arena battle: each nation's team fields a
round cartoon fighter (or squad) with a shared HP pool. Fighters
auto-shoot each other on combat ticks, driven entirely by viewer
likes, gifts, follows and shares. A country is eliminated at 0 HP;
the last country standing wins, or — when the round timer expires —
the country with the most remaining HP (ties: more gift value, then
sudden-death overtime). A victory ceremony celebrates the winning
flag and top-3 contributors, then the next round auto-starts with
fresh HP and a cleared arena.

## How to play (viewers)

- **💬 Comment your country** — name (`Brazil`), flag emoji (`🇧🇷`)
  or ISO code (`BR`), case-insensitive. First comment assigns you
  to that country's team for the round; team-switching is locked by
  default (`allowTeamSwitch`). Your name + photo appear on your
  country's fighter nameplate and in the contributor list. On-screen
  instruction: "Comment your country to join the fight".
- **❤️ Likes** — morale: +1 attack power per 10 likes for your
  country (batched per viewer, capped at +10).
- **🔥 Any other comment** — feeds the shared hype meter; at the
  milestone (20) the crowd cheers and every country gets +1 attack.
- **🎁 Gifts** — heal / reinforce / rocket (table below). A gifter
  with no team joins the smallest alive country.
- **➕ Follow** — small heal (+3 HP) for your country.
- **🔁 Share** — attack-speed buff (damage ×1.5 for 8s).
- **Join** — a join flash greets you; no combat effect.

## Input → action table

The source page publishes no gift→action mapping; these are the
prompt's suggested defaults, all editable in `SETTINGS`.

| Input | Effect |
|---|---|
| Comment country name / flag / ISO | Join that team (once per round, locked) |
| Comment (other) | +1 hype (2s per-viewer cooldown); milestone = all +1 attack |
| Like | +1 attack per 10 likes, batched, cap +10 |
| Gift small (1–99) | Heal +5 HP |
| Gift medium (100–499) | Reinforce: +1 fighter (max 5) and +15 shield |
| Gift large (500+) | Rocket: 30 damage to the current leader (max 3 in flight, extras queue) |
| Follow | Heal +3 HP |
| Share | Attack-speed buff ×1.5 for 8s (10s cooldown) |
| Join (room entry) | Join flash only |

## The round loop

Lobby (countries form, fighters idle-bob) → battle (combat ticks
every 650ms: each alive country shoots a rival — the leader half
the time — damage numbers fly, shields absorb first) → elimination
at 0 HP → victory ceremony (winning flag, confetti, top-3
contributors, round-win tally) → auto next round. Timer expiry:
most HP wins; equal HP goes to more gift value, then sudden death.
If fewer than two real countries joined, bot countries fill the
arena to three so an empty or one-country room still demo-fights.

## Edge cases

- **Spam** — one team assignment per viewer per round, duplicate
  country comments ignored for 5s, hype comments on a 2s cooldown,
  likes batched per viewer, gift effects queued, rockets capped at
  3 in flight with a visible queue.
- **Empty room** — bot countries (Canada/Japan/France…) fight a
  demo round; the screen is never static.
- **Arena full** — beyond `maxCountries` (6) new countries join as
  supporters of the smallest alive country.
- **Mid-battle join** — a new country spawns at 60% HP.
- **Disconnect** — timers freeze and events queue in the engine;
  round state (countries, HP, viewers, wins) is saved and restored
  on reconnect/restart.

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: country roster (name /
ISO / flag / colour / aliases), max countries, team-switch lock,
HP per country, lobby / round / ceremony / sudden-death lengths,
combat tick and damage, likes-per-attack, hype milestone, the full
gift→action table (heal / shield / rocket magnitudes, rocket cap),
follow heal, share buff, bot demo on/off, instruction text.

## Depth pass (2026-12-15)

Bespoke systems on top of the arena loop, all exact-word commands
(checked against the 30-country roster — no name/ISO/alias collision),
no-op during ceremony, reset each round (XP persists). One 48px strip
between header and scene (scene 906px before and after); CTA teaches
the words; canvas shows quake cracks/banner, golden flags, golden
shield arc and the rally spotlight beam.

- **🎵 ANTHEM charge** — chat taps `ANTHEM` (+6, 5s per viewer, joins
  the smallest alive country if teamless) and normal comments (+3),
  likes, gifts, shares and follows also charge it. At **60–99**,
  `ANTHEM` sings the claimer's nation to +2 attack, +10 shield and
  +15 contributor points. At **100 unspent** the OFF-KEY ANTHEM boos
  the leader for −8 HP (floor 1, never an elimination).
- **⚡ BLITZ / 🛡️ BUNKER war-plan vote** — first to 3, switchable, 45s.
  BLITZ: like-morale buckets grant +2 attack. BUNKER: gift shields
  doubled (small +5 shield, medium +15 extra shield).
- **🌍 Arena QUAKE vs BRACE x3** — periodic (50s, armed) or
  chat-spotted `QUAKE` once 3+ real viewers stand; 3 distinct `BRACE`
  in 8s steadies the arena (+10 charge), expiry cracks the leader
  for −12 HP.
- **📣 RALLY x3 comeback** — once the weakest living nation with a
  real fan trails the leader by 25+ HP, chat rallies it +25 HP and
  +1 attack, once per round.
- **✨ GOLDEN FLAG every 5 gifts** — first `FLAG` claims it: join the
  smallest alive country if teamless, +15 shield, +20 points, and a
  golden shield that absorbs the next off-key/quake penalty.
- **🏆 Rumble Ranks XP** — Recruit → Flagbearer → Captain → Champion
  → Legend (0/10/25/50/100 XP), persisted in localStorage
  (`061-country-rumble-crew`); depth fields exposed in
  `window.__tiklive.state()`.

Proof: `node tests/depth-061.mjs` — 37/37 (idle/strip geometry,
normal flow, inactive + exact-word no-ops, anthem claim + overflow,
both vote effects, quake defense + expiry, rally comeback, golden
flag + shield absorb, XP persist/reload, ceremony guard, next-round
reset, flood, 0 pageerrors); screenshots
`tests/screenshots/depth/061-*.png` vision-read. Weak spots: engine
legend pill covers strip centre in busy floods (pre-existing),
periodic quake armed but not waited out, charge has no decay, quake
expiry HP asserted as a bound (combat damage interleaves).

## How to test

```bash
bash tests/run-all.sh 061-country-rumble
```

Or open `http://127.0.0.1:8901/games/061-country-rumble/?sim=1`
and use the simulator panel.

## Test sequence (`tests/sequences/061-country-rumble.json`)

Join flash, country joins by name (`Brazil`, `india`), ISO (`TR`,
`IN`) and flag emoji (`🇧🇷`), a hype comment, likes (morale),
small heal, medium reinforce, large rocket vs the leader, share
buff, follow heal, more likes/gifts including a second rocket, and
a final share. The battle runs to a timer/elimination winner
inside the harness window, so the screenshot shows the victory
ceremony with the winning flag and top contributors.

## Judgment calls

- **Gift mapping** is not stated on the source page; the prompt's
  suggested table is implemented verbatim (heal +5, reinforce,
  rocket vs leader) as editable settings. Medium does both halves
  of "extra fighter or shield": +1 fighter and +15 shield.
- **Country roster**: 30 countries with flags, colours and common
  aliases (e.g. `AMERICA`, `KOREA`, `HOLLAND`); matching is
  name/flag/ISO, case-insensitive, whole-word.
- **Timers are test-friendly** (lobby 3.5s, round 9s, ceremony
  12s) so the harness genuinely reaches a winner; real-stream
  values (30s / 3min / 15s, sudden death 30s) are in settings
  comments.
- **Teamless helpers**: gifts/shares/follows from a viewer with no
  team place them on the smallest alive country so the effect is
  credited; likes only help once you have joined a country.
- **Hype milestone** gives +1 attack to every alive country (the
  prompt leaves the hype payoff open).
- **Audio**: engine synth only (shot pops, rocket whoosh beep,
  heal pop, elimination sting, victory fanfare); no music files
  ship (offline rule).

## Deviation from the prompt

The prompt calls for chunky 3D cartoon fighters (Unity/Godot/
Three.js). This build is a **detailed 2D canvas stand-in**: a
floodlit stadium arena (crowd stands, flag bunting, floodlight
cones, sand ring) with chibi country fighters — helmets, jerseys
with flag patches, scarves, backpacks, chunky blasters, squad
minis, shield bubbles, buff lightning, tracer fire, arcing
rockets, hurt/heal/win expressions, elimination ghosts and a
confetti ceremony — no external assets, works fully offline.
