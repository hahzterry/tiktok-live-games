# Reef Rush · 111 Aquarium

Open the static game with `?sim=1` to practice, or run **Start Reef Rush.cmd** in [local/reef](../../local/reef) for TikTok LIVE. The local edition requires Node 22.13 or later. Open http://127.0.0.1:8766/ for Studio. Use http://127.0.0.1:8766/play as a 1080 × 1920 browser source. Keep one game view open during a stream.

The dashboard and game are separate. Open the game first with **Open game** or a browser source at http://127.0.0.1:8766/play. Keep one game view open. Only the game goes on stream. Use **Run demo** to practice, or enter the public username of a channel currently LIVE and select **Connect**. The direct connector supports EULER_API_KEY through the server environment when required by the signing service. Practice progress and each live room have separate saves.

## Feeding and the Shark King

- Every 100 room likes queues a wave of food. Every 100 likes from one viewer also gives that fish +5 growth. A pink outline highlights the top feeder. The dashboard tracks the leader and the next buffet.
- Every fifth like wave adds 15 seconds of Gold Buffet. Chat **BITE** every three seconds for +6 growth. During double growth this becomes +12. In practice, click **500 likes**, wait for the fifth wave, then **Bite**.
- **Shark King** is on by default for gifts or completed gift streaks worth at least 1,000 coins. Change the minimum or turn it off in Studio. It replaces normal growth for the triggering gift. It eats every fish including shielded fish and clears the round. Session totals and crew XP survive. New interactions during the attack are processed in the next tank. **Test shark** simulates a qualifying gift and clears practice fish.

## Chat play

Commands are case-insensitive and can begin with ! or /. The game and announcer share a command list. Commands, bot-style lines beginning with ! or /, and command-only chants bypass voice synthesis. Ordinary sentences containing game words can still be read aloud.

- **HELP** cycles quick tips. **RANK** shows your position and growth.
- **COLOR rainbow** adds a sparkling trail. Try pink, purple, blue, cyan, mint, green, gold, red or orange. **COLOR off** removes it.
- **CHEER @name** sends a heart and +3 growth to another fish, and +1 to yours. **CHEER** by itself finds the smallest other fish. Each sender can cheer once every 15 seconds.
- **DANCE** from three different players within 20 seconds starts a 12-second disco. The voters get +4 each and the other fish get +2. During the party DANCE makes your fish flip. Voting reopens after 30 seconds.

## Live voice

Use **Set Router Key.cmd** for Fish Audio S3 Pro and free chat models, or provide OPENROUTER_API_KEY to the server. Kyla uses paid AssemblyAI speech. See the [voice host guide](../../local/reef/Voice%20host.md) for settings and privacy. **Test voice** plays a private dashboard sample. For an audio routing check, enable **Speak in practice** and press **Welcome**. Capture audio from the game source once.

The host can answer chat, fill quiet moments, group welcomes, thank individual viewers at 100-like intervals and acknowledge gifts. Speed starts at 1.18× and increases with the queue. Older or duplicate comments and some unsafe text are skipped. Filtering cannot catch all unwanted speech. **Clear speech** cancels audio and clears pending lines.

Use **Set Voice Key.cmd** for a replacement key, then restart the server. The key is stored under the current Windows profile using DPAPI, outside the game files. An ASSEMBLYAI_API_KEY environment variable takes precedence. Dashboard preferences are saved separately in %LOCALAPPDATA%\ReefRush. See https://www.assemblyai.com/docs/tts/getting-started/quickstart for the speech API.

Type DASH every five seconds to race for a pearl. The first fish to arrive earns five growth and the other racers earn one. Three catches trigger 12 seconds of double growth for everyone. Pearls return after 5.5 seconds. Gifts also give a 4.5-second protective aura.

Type **OPEN** to start a team chest and collect the first key. After that, each OPEN, food drop from 100 likes, or gift adds a key. A player can send OPEN once every three seconds, so one person can finish the chest for free. At three keys, every player fish gets four growth (eight during double growth) and eight seconds of protection. Longer shields stay active. The next chest is available 30 seconds after unlocking. In Practice, try **Open**, **100 likes**, then **Small**, or click **Run demo**.

A living tank where every viewer gets their own fish, named and
avatar-tagged. Gifts grow your fish goldfish → tropical → angelfish →
turtle → shark; big fish hunt fish two or more stages smaller; eaten
fish respawn as goldfish with a "times eaten" count. No global
game-over: the ecosystem persists, with periodic feeding frenzies
(double growth) and a biggest-fish crowning ceremony.

## How viewers play
- **Join:** no keyword required — your first comment, gift, like,
  follow, share or join spawns your fish with your name + photo.
  Commenting **`fish`** or **`me`** explicitly claims one. One fish
  per viewer; tank cap 40, extras queue visibly as "waiting to swim
  in" and their gift growth banks until they swim in.
- **Gifts grow YOUR fish:** small +8 growth, medium +20, large +55
  (a full stage jump), plus +1 per 50 coins. Growth applies at a
  capped rate; spam-gift excess banks as visible `+N` credit on your
  name pill. Unjoined gifters auto-claim a fish — paid gifts never
  drop (FIFO queue).
- **Hunting:** turtles and sharks chase fish 2+ stages smaller
  (small fish flee). A meal gives the predator +6 growth and starts
  its hunt cooldown; the prey respawns as a goldfish. Shark cap 3 —
  a fourth shark's growth banks just below shark size until a slot
  frees.
- **Likes:** every 100 likes drops food pellets; fish race to nibble
  (+2 growth for whoever reaches a pellet). **Share** = food burst.
  **Follow** = sparkle spawn (existing fish get +2 growth).
  **Later comments** make your fish do a bubble-ring flip, once per
  30 s.
- **Streamer:** `C` / button crowns the biggest fish now, `F` starts
  a feeding frenzy, `H` toggles hunting, Reset clears the tank.
  Frenzy/crowning timers are the unattended fallback
  (`autoEvents: false` makes them streamer-only); streamer input
  pre-empts them, gifts never trigger them. Six ambient AI fish
  keep an empty room alive. Fish sizes/crown persist 30 min across
  reloads.

## Input → action (as implemented)
| Input | Effect |
|---|---|
| Comment `fish` / `me` (or any first action) | Claim your fish |
| Later comment | Bubble-ring flip trick (30 s cooldown) |
| Gift small / medium / large | +8 / +20 / +55 growth (+1 per 50 coins), ×2 in frenzy |
| Big fish touches 2+-stages-smaller fish | Eats it; prey respawns as goldfish, predator cooldown |
| 100 likes | Food pellet drop, fastest fish nibbles +2 |
| Follow | Sparkle spawn (+2 growth if you already swim) |
| Share | Food burst |
| Join | Fish spawns with a welcome float |

## SETTINGS (top of `game.js`)
`stages` (names/emoji/thresholds/sizes), `growthByTier`,
`growthPerCoins`, `growthApplyPerSec`, `huntEnabled`, `huntStageGap`,
`huntMinStage`, `huntCooldownMs`, `respawnMs`, `eatGrowth`,
`sharkCap`, `tankCap`, `ambientFish`, `likesPerFoodDrop`,
`pelletsPerLikeDrop/Share/Frenzy`, `foodGrowth`, `autoEvents`,
`frenzyIntervalMs`, `frenzyMs`, `crownIntervalMs`, `ceremonyMs`,
`trickCooldownMs`, `leaderboardRows`.

## Judgment calls / defaults
- Every value the prompt flags as not stated / suggested default is a
  SETTINGS entry above (stage thresholds, gift growth, hunt gap and
  cooldown, respawn delay, tank/shark caps, food rules, frenzy and
  crowning cadence).
- A crown is awarded every 90 seconds of play. An automatic feeding frenzy starts every minute while players are present. Hunters wait 15 seconds between meals. Eaten players retain pending growth credit.
- Shark patrol warns players after 50 seconds without a join, comment, like, gift, share or follow. At 60 seconds a shark sweeps up idle fish, even when the tank has free spots. Activity before the bite saves the fish. The patrol waits for net rescues and crown ceremonies. A quiet viewer may still be watching. This connector has no complete departure list.
- The waiting list also expires idle entries. Returning players can type **FISH** to reclaim saved growth and pending credit. Shark King remains a separate full reset.

## Extra chat commands
All depth
words exact-match and are intercepted BEFORE the comment handler —
a depth word never spawns a fish or triggers the flip trick by
itself; only a successful SURGE/SHELL benefit auto-claims a fish,
exactly like an unjoined gifter.
- **Tide charge:** plain chat +3 (5s/viewer), `SURGE` pumps +6
  (5s), gifts +6/+10/+14, likes +1/10, share/follow +5. At 60-99
  `SURGE` claims it: claimer's own fish +12 growth credit + 6
  pellets (unjoined claimer auto-claims; over tank cap the credit
  banks on the waiting entry). At 100 unspent: WHIRLPOOL — pellets
  wash away, biggest fish spooked off hunting 10s. Growth and
  banked credit are never taken; shark cap untouched.
- **Vote:** `GROW` vs `FEAST`, first to 3 distinct, switchable,
  45s. GROW: every gift +4 bonus growth. FEAST: food drops +4
  pellets, meals +4 growth, hunt cooldown halved.
- Three different viewers typing **NET** cast the net. It also drops every 50 seconds with at least two player fish and an exposed target. The rope traps up to three swimmers. Three different viewers typing **SNIP** within eight seconds free them, earn 10 tide charge and give the rescued fish a short shield. Otherwise the net lifts its catch for five seconds, removes pellets, deducts up to 15 tide charge and delays the biggest fish's next hunt. The fish return with their growth intact. NET has a 20-second cooldown.
- **Comeback:** smallest viewer fish trails biggest by 40+ growth
  opens `RESCUE` x3 distinct: +15 growth credit + instant respawn.
  Once per crowning cycle, re-arms each cycle.
- **Golden shell:** every 5 gifts a shell glints; `SHELL` claims
  it — claimer's fish (auto-claimed if none) gets a 60s hunt
  shield (predators ignore it) +6 growth credit.
- **Tank Crew XP:** Fry/Swimmer/Reef Keeper/Captain/Tank Legend,
  saved per room in localStorage (`111-aquarium-crew`), Reset clears depth state + crew XP.
