# Midnight Manor

Pick a door before the Warden pounces. If half the ghosts escape or get rescued, the room earns a key. Take three keys in five hunts to win the night.

### Start a show

1. Follow the [Studio setup](../../local/studio/README.md), then open [game 046 in the local dashboard](http://127.0.0.1:8768/#046-midnight-manor). Select **Demo** to see a practice crowd. If a studio is already open, select 046 there.
2. Add [the game output](http://127.0.0.1:8768/play) to OBS as a 1080 × 1920 browser source with audio. Keep the control panel private. Open the output before connecting since a handoff restarts the hunt.
3. Start a public TikTok LIVE, enter the channel in the panel, and select **Connect**. For a voiced game, select **Enable AI host** after connecting. The button also works in practice. It consumes provider credits where applicable.
4. Pin a simple introduction like “Hide behind 1, 2 or 3! Tap for a clue. Type SAVE when the cat strikes.”

You can also [play on this computer](http://127.0.0.1:8768/games/046-midnight-manor/) without broadcasting. Tap a door or use keys 1–3. To play the original game, open [Classic](classic.html) and see the [lamp rules](Classic.md).

### What viewers can do

| In chat | Result |
| --- | --- |
| `1`, `2`, `3` | Pick the heart, moon or clover door. Red, blue and green also work. Change your mind until the lock. |
| `ME` | Choose a random door. |
| `1 WIZARD`, `2 CROWN`, `3 RANGER` | Add a costume to any door number. Your ghost keeps it when you switch doors during the hunt. |
| `LOCK 2` | Commit before the clue. Escape unaided for three stars. A normal escape or a rescue earns one. |
| `SCORE` | See this night’s stars and your best survival streak for the session. |
| `BOO` | Send bats flying and add 10 light once each hunt. The third distinct player hiding adds 20 light. |
| Likes | Each like adds one light. The first 100 reveal a safe door. Each further 100 grants a rescue charm. |
| Share or follow | Add 25 light once per viewer per action each hunt. |
| Gifts | Small gifts rescue one ghost, medium gifts rescue three, and large gifts save the room. Charms can protect the current hunt or free ghosts after a reveal. |
| `SAVE` or `SAVE Luna` | Free a ghost, even yourself, during the eight-second rescue window. One rescue command per viewer. |
| Ask a question | With the host enabled, Nell can answer filtered chat while the room plays. |

Each hunt gives viewers 22 seconds to hide, followed by a short lock and reveal, then eight seconds for rescues. A new pick after the lock queues for the next hunt. The round control can set a hiding time between 12 and 90 seconds. Results name the night’s top star earner. The three unnamed house ghosts in the empty room never add players, points or keys.

The Warden uses earlier door counts to weight his next hunt and never checks the same door three times in a row. The target is set before the first pick. Popular doors can become risky. Neither a gift nor an AI reply can change the target.

### The treasure vault

Earn three keys by the end of hunt five to unlock a 23-second memory game. Watch and listen to the three flashes. Send the digits in order in one comment, such as `231` if the moon, clover and heart flashed in that order. Single digits and taps also work. Each viewer has a separate entry. Early guesses wait until the first sequence finishes. After a miss, try again in 1.8 seconds.

The lights repeat once after 12 seconds. Fill the replay meter with 50 likes or a gift to hear the melody again sooner. The first correct answer opens the chest and starts a seven-second finale. Everyone who solves earns five stars once. Missing the code still counts as escaping the manor.

Try [the vault by itself](http://127.0.0.1:8768/games/046-midnight-manor/?vault=1) or select **Practice treasure vault** in Studio while disconnected. This resets the practice hunt and runs an unscored bonus. On devices without WebGL 2 the show uses a lightweight version automatically. You can also [force lightweight mode](http://127.0.0.1:8768/games/046-midnight-manor/?quality=lite).

### Nell, the night clerk

The optional host uses the local Studio server. It reads `OPENROUTER_API_KEY` and `ASSEMBLYAI_API_KEY` from the process environment or the existing Windows user’s encrypted Reef Rush credentials. Keep secrets outside this folder. They stay out of the browser and OBS. The public demo runs the game without those services.

OpenRouter’s free chat router receives filtered viewer questions and a limited summary of the hunt. AssemblyAI voices approved lines using Kyla, including short filtered player names on personal replies. Commands bypass the language model. Automated filtering can miss things. Use **Stop AI host** for manual commentary. Switching games or channels turns the host off. Avoid capturing audio twice.

Nell chooses one optional bonus per hunt. **Ember** raises BOO to 25 light. **Glow** adds 30 light. **Echo** frees two ghosts per SAVE. Local code enforces the rules. If a service is unavailable, the game can continue with scripted responses, captions and browser speech where supported. The dashboard shows the current provider status. When OBS blocks audio, try **Open output** in Chrome with audio allowed and capture that window instead.

### Checks

Run `npm test` from `local/studio`. From the repository root with Playwright available, run `node tests/manor.mjs` for simulated Studio and OBS checks and `node tests/depth-046.mjs` for Classic. The [art notes](Art.md) include instructions for building the Blender models and the prompts for the three illustrations.
