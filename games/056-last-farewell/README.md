# Last Farewell — TikTok LIVE Game

> **Content note:** this is a funeral/memorial ceremony game. Only
> run it where that theme is appropriate for your audience, and
> frame it as a tribute/memorial moment. The tone is respectful
> and warm throughout — no jokes, memes or comic reactions anywhere
> in the game. (Also recorded as `SETTINGS.contentNote`.)

Viewers join the mourners in a village square at dusk. Gifts bring
candles, the wailing women, the brass band, white doves and the
priest. The ceremony runs in phases as the tribute meter fills —
gathering → candle lighting → procession → farewell — and ends
with the dove release, the priest's blessing and a quiet closing
screen before a new ceremony begins. No lose condition.

## How to play (viewers)

| Input | Effect |
|---|---|
| 💬 Comment (any) | Joins the mourners (name + photo, dark formal dress 🖤), once per ceremony. Set `joinWords: ['JOIN','ME']` to require a keyword |
| ❤️ Likes | Every 25 likes = +1 tribute point; candlelight warms the square as the meter grows |
| 🎁 Small gift (1–99) | A candle 🕯️ is placed, labelled with the gifter's name, +2 tribute |
| 🎁 Medium gift (100–499) | The wailing women sing 👵🎶 / the brass band plays a slow phrase 🎺 (alternating), +5 tribute |
| 🎁 Large gift (500–1,999) | White doves 🕊️ are released over the church, +12 tribute |
| 🎁 Very large gift (2,000+) | The priest's blessing 🙏 with the full brass band, +25 tribute |
| 🔁 Share | +5 tribute points |
| ➕ Follow | Joins holding a lit candle 🕯️ (or takes one up), +2 tribute |
| 🚪 Join (room entry) | A mourner takes a quiet place at the edge (cosmetic) |

Gifters who haven't joined become mourners automatically. Gift
moments queue in arrival order so a flood becomes a sequence, not
a pile-up. A ceremony only starts once at least one real viewer
has joined — tribute before that doesn't count. On-screen mourners
cap at 30; the rest stay in the roster. A mute toggle sits on the
scene (bottom right), and audio is low bells/hymn phrases only.

## The loop

Phases begin at tribute thresholds (gathering 0% → candle lighting
15% → procession 50% → farewell 80%). At 100%: final dove release,
the priest's blessing, a quiet closing screen thanking the
mourners by name, then a new ceremony gathers (mourners stay,
candles and figures reset). Set `autoStartNextCeremony: false` to
hold the closing screen until the next comment. Set
`SETTINGS.dedication` to dedicate a ceremony to a name or memory.

## Depth pass (2026-12-15)

Bespoke systems on top of the ceremony loop, tone kept respectful
throughout. All depth words are exact-match comments (`toll please`
stays a normal comment) and are no-ops while the farewell is closing.
One 48px strip between header and scene shows glow/vote/context/rank;
the scene is not shrunk.

| Word | Effect |
|---|---|
| 🔔 `TOLL` | Charges the **vigil glow** +6 (joins the mourners, 5s per-viewer). Normal comments/likes/gifts/shares/follows also charge it. At **60–99** TOLL tolls the church bell: +4 tribute, caller takes a lit candle and steps 2 places toward the bier. At **100 unspent** the candles **gutter**: −4 tribute |
| 🎶 `HYMN` / 🤍 `SILENCE` | Tone vote, first to 3, switchable, 45s. HYMN: gifts +2 tribute. SILENCE: share/follow +2 tribute |
| 🌬️ `DRAFT` / 🤲 `SHELTER` | A cold draft threatens the candles — periodic (~50s) or chat-spotted with `DRAFT` once 3+ real mourners stand. `SHELTER` x3 distinct viewers in 8s cups the flames (+10 glow); expiry costs −3 tribute and gutters 3 placed candles |
| 🕯️ `RELIGHT` | Comeback, once per ceremony: at 6+ real mourners the back rows stand in shadow — `RELIGHT` x3 distinct brings the last 3 real mourners to the front with lit candles, +3 tribute |
| 🏮 `LANTERN` | Every 5th gift raises a **golden lantern** (drawn over the square). First `LANTERN` claims it: front of the procession, lit candle, and a shield that absorbs the next gutter/draft penalty |

**Vigil Keeper ranks** — XP from comments/votes/gifts/shares/follows
and every depth action, persisted in localStorage across ceremonies
and reloads (reset clears): Mourner → Candle Bearer (10) → Lantern
Keeper (25) → Bell Keeper (50) → Keeper of the Vigil (100). Glow,
vote, draft, relight, lantern and shield reset each new ceremony;
keepers and mourners stay.

Proof: `node tests/depth-056.mjs` (42 checks), harness
`bash tests/run-all.sh 056-last-farewell`, screenshots
`tests/screenshots/depth/056-*.png` (1080x1920 + 390x844).

## Edge cases

- **Spam** — comment join deduped per ceremony; likes batched;
  gift moments FIFO-queued.
- **Empty room** — three house mourners (Elder Rosa, Old Tomas,
  Widow Ana 🤖) with candles keep the scene alive, but the
  ceremony doesn't start until a real viewer joins; house
  mourners never appear among top contributors.
- **Ties** — two gifts at once queue in arrival order.
- **Disconnect** — closing timer freezes; mourner list, phase,
  meter and candles are saved on every event and restored on
  reconnect/restart.

## Streamer controls

Edit `SETTINGS` at the top of `game.js`: `contentNote`,
`dedication`, `joinWords`, phase thresholds, `tributeTarget`,
`likesPerTributePoint`, `giftTributePoints`, `priestMinCoins`,
`shareTributePoints`, `followTributePoints`, `mournerCap`,
`closingMs`, `autoStartNextCeremony`, AI mourners. Plus the
on-scene mute toggle.

## How to test

```bash
bash tests/run-all.sh 056-last-farewell
```

Or open `http://127.0.0.1:8901/games/056-last-farewell/?sim=1`.

## Test sequence (`tests/sequences/056-last-farewell.json`)

Join (edge of square), three comment-joins (ceremony starts), 300
likes, small / medium / large gifts (candle / wailing women /
doves), share, follow (lit candle), another mourner, a
2,500-coin priest's-blessing gift, final likes. With the test
tribute target the meter passes every phase and reaches 100%
inside the harness window, proving the dove release, blessing and
closing screen.

## Judgment calls

- **Test-friendly tribute target:** `tributeTarget: 40` (real
  stream 100, a 4–6 minute ceremony) and `closingMs: 7000` (real
  20000), so the harness genuinely completes a ceremony. Real
  values are in the comments.
- **Phase thresholds** (15/50/80%) make the prompt's "candle
  lighting to 50%, farewell to 100%" concrete as meter bands;
  gathering is the opening band rather than a separate timer.
- **Medium gifts alternate** wailing women / brass band — the
  prompt assigns both to the medium tier ("sing / plays a
  phrase"), so each medium gift brings the next of the two.
- **Gift tribute points** (+2/+5/+12/+25) and follow +2 are
  unstated in the prompt; all are settings. Priest threshold
  2,000 coins ("very large", unstated) is a setting too.
- **Finale always includes** dove release + blessing at 100%,
  even if no very-large gift arrived — the prompt's farewell
  ending.

## Deviation from the prompt

The prompt recommends soft, respectful 3D (Unity/Godot). This
build is **original canvas art**: a dusk village square with a
stone church (glowing rose window, swinging bell, lit cross),
cypress trees, lamplit houses and cobblestones; a flower-covered
bier with framed portrait and corner candles; the wailing women in
headscarves singing, a brass band (trumpet and drum), and the
priest in white-and-gold vestments giving the blessing; and rows
of mourners in dark formal dress with bowed heads, clasped hands,
white flowers and flickering held candles. Placed candles are
labelled with the gifter, doves with olive sprigs circle up on
release, and candlelight warms the square as tribute grows. No
external assets, works fully offline. Brass/choir audio is the
engine's low synth bells and hymn phrases; volume is kept low and
dignified.
