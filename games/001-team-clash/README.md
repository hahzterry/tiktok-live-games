# Team Clash

Two viewer teams (A vs B) fight a continuous battle on a side-on arena.
Gifts fire special attacks for the sender's side.

## Team rally

Three different teammates typing **GO** within 20 seconds double their fighters’ automatic damage for 12 seconds. **A GO** or **B GO** joins and votes in one comment. Each player can charge only one side. The three diamonds fill as the votes arrive. Likes and gifts keep their normal values.

## Controls (chat)

| Input | Effect |
|---|---|
| Comment `A` / `B` | Join that side (1 fighter per viewer). Commenting the other letter switches sides — once per round, 10s cooldown. |
| Comment `ATK` / `DEF` / `HEAL` (aliases ATTACK/GUARD/MEDIC, `BAL` resets) | Stance for your fighter (8s change cooldown; `A ATK` joins + sets stance in one comment). ATK = 1.6x fighter DPS; DEF = 0.6x DPS but each defender blocks 4% of all incoming team damage (cap 24%) and raises a shield wall; HEAL = 0.4x DPS but mends +2 team HP per combat tick (prevents KO, never erases round damage). Stances reset each round; ring + label badge show stance. |
| Like | Damage to the enemy team: each like = 1 damage point, applied in 1-second buckets. Likes from a team member hit the opposing team; likes from spectators hit the team currently ahead. |
| Gift small (1–99 coins) | Strike — 25 damage for the sender's team. |
| Gift medium (100–499 coins) | Area Blast — 80 damage + screen shake. |
| Gift large (500+ coins) | Heavy Strike — 200 damage + team-wide 1.5x damage buff for 10s + big shake. |
| Follow | +5 morale for the follower's team (temporary damage boost, 15s). |
| Share | Confetti + fighter cheer. |
| Join | Welcome banner only. |

## Loop

- 3-minute rounds (default `SETTINGS.roundLengthMs`). Fighters clash automatically; each fighter deals damage every 500ms.
- Win metric (default `SETTINGS.winMetric = 'damage'`): the team that dealt the most damage when the timer ends wins. If a team's HP hits 0 first, that round ends immediately.
- Tie at timer end → overtime sudden-death: fighters hold for 20s and only viewer damage (likes/gifts) decides; after that auto-combat resumes, next hit wins.
- **Underdog Surge (comeback):** a team trailing by ≥150 round damage gains +25% damage (fighters, likes, gifts) until the gap closes below 100. Gold header glow + ⚡SURGE tag + aura.
- **Gift Chain:** same-team gifts within 6s of each other stack +15% damage per link (cap +60%); chain ×3 banners. Counterplay: DEF stance.
- **Levels + Captain:** round damage levels a viewer Lv1–4 at 100/250/500 (+25% own fighter DPS per level, badge on label). Each team's top round-damage viewer (≥100) is crowned 👑 Captain (identity only, no extra power); captains named on the victory screen.
- **Final 30:** last 30s of rounds ≥60s, all damage ×1.5, red pulsing timer.
- 10-second victory screen names the winning side and the top 3 damage dealers, then the next round auto-starts with teams kept.
- Empty room / one-sided room: AI fighters ("AI Bolt", etc.) fill each side up to 3 fighters, so the screen never stalls. When real viewers fill a side, surplus AI retire.

## Streamer controls

On-screen buttons: Start, Pause, Reset round, Mute. All tunables live in the
`SETTINGS` object at the top of `game.js`: round length, victory length, win
metric, team HP, damage per like, fighter DPS, switch cooldown / max switches,
follow morale, gift-tier → attack mapping (damage + cooldown + buff), auto-balance,
AI minimum, team colours/names, join text, roster keep time (60s across disconnect).

## How to test

```bash
bash tests/run-all.sh 001-team-clash
```

The scripted sequence (`tests/sequences/001-team-clash.json`) covers: Ava joins A,
Liam joins B, Maya joins A, a 50-like bucket, a gift of each tier (Noah small,
Zoe medium, Ethan large), a share, a follow, a plain comment, then Ava switches
A → B after the 10s cooldown. The harness asserts game state changed and saves
a screenshot to `tests/screenshots/001-team-clash.png`.

Manual checks (open with `?sim=1` for the simulator panel):

- (a) Comment `A` then `B` with the same name — the fighter switches sides.
- (b) Send a gift — an attack with the sender's name appears in the feed within 1s.
- (c) A full round ends, declares a winner, and restarts. For a quick check, set
  `SETTINGS.roundLengthMs = 20000` in `game.js` and reload.
- (d) Load the page with no events — AI fighters battle on both sides.
- Disconnect/reconnect: the sim panel's Disconnect freezes events; rosters are
  saved every 15s and restored for 60s after a reload.

## Stadium artwork

The built-in imagegen tool created the original background in text-to-image mode. The game loads the optimized WebP file [stadium.webp](stadium.webp) and draws the fighters and lighting effects on top.

### Generation prompt

> Original full bleed square 1:1 background image for a polished animated arcade game. An EMPTY futuristic esports stadium designed for two teams of tiny friendly robots. Gorgeous high-budget 3D animated movie render, crisp shapes, clean saturated lighting. Symmetrical composition with the left half glowing cherry red, the right half glowing electric cyan blue, a luminous purple dusk sky. Straight-on wide angle view, slightly looking down. Upper half packed spectator tiers filled with many tiny soft dots of light like a blurry colorful crowd. Sporty LED strips, canted spotlights shining onto center, hanging unmarked banners. Lower half is an entirely EMPTY flat round futuristic metallic sports platform viewed in perspective as a wide ellipse, with a softly glowing circular boundary, from y=50% down to very bottom. Purple matte low contrast floor at center. Gentle sparse flecks of confetti. Nothing obstructs the platform. No characters in foreground, no props on court, no words, no signs, no lettering, no digits, no logos and no HUD. Intended for drawing characters on top.
