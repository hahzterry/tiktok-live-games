# Pebbleton • Town Hall LIVE

## Start on this PC

1. In a complete checkout, open the **local/pebbleton** folder and double-click **Start Pebbleton.cmd**. Leave the server running. The launcher uses Node.js 22.13 or newer and installs the locked dependencies if necessary.
2. Open [Pebbleton Studio](http://127.0.0.1:8767/). Use **Open game** once to put the [portrait game](http://127.0.0.1:8767/play) in its own window. Click **Click to enable live audio** if Chrome asks. The studio preview is always silent.
3. Try **Speak in practice** and **Run demo** in the studio. You can also send a rule, change the practice name, vote, send a gift or add 100 likes. **Reset** clears the practice queue. **Test voice** plays only in the dashboard. Turn off **Speak in practice** after testing to stop off-air narration.
4. For a stream, capture the game window and its audio, or use the overlay link as a browser source at 1080 × 1920 with audio enabled. Keep only one game output open so the intended source plays the voices. Use the source’s interaction option to click inside it if audio is blocked. Keep the studio controls off the stream.
5. Start a public TikTok LIVE. Enter its **@username** in the studio and click **Connect**. Wait for **Live** and **Game connected**. Connecting clears practice activity. The connector listens to events from an existing public room. It cannot start the broadcast. The studio shows connection, retry and audio messages. Disconnect to return to practice.

The game is local to this computer. Leave the game visible during capture for the smoothest animation. To close, disconnect from TikTok, close the game and stop the server with Ctrl+C.

## What viewers do

### Pip versus Mochi

Type **DUCK** or 🦆 for Pip, or **CAT** or 🐱 for Mochi. The first vote starts a 30-second election. Everyone gets one vote and can switch sides. The short names only count when sent on their own. A sentence such as “All cats wear hats” still becomes a rule.

Pip adds ten percentage points to approval odds within the normal limits. Mochi doubles the coffee earned from likes. A winner serves 45 seconds. **100 likes during that term** crown both candidates for the rest of the term. Ties start with both perks for 22.5 seconds. A new election can begin as soon as the crowns disappear.

### Make a law come to life

Pass a rule about pizza, music, naps, love, water, donuts or pets to see a themed effect. Other topics call down shooting stars. Each effect lasts 16 seconds or until a new law passes. **ENCORE** adds four seconds per person for up to two people. The second supporter triggers fireworks and adds 15 coffee while the cup is filling. These commands work while waiting in line and are never read as submissions.

### Getting through the gate

- A normal comment puts the viewer in line for a town entry pass, with their name, photo or initial, rule, job, visit count and a pass number. The ordinary queue holds 12 and a viewer can have one ordinary application at a time.
- The applicant reads up to 12 words. Officer Stamps riffs on a detail of the rule, announces a silly town law, then stamps the result. Repeated words are shortened. Three identical consecutive applications trigger an echo gag. Commands stay out of the speech queue.
- **YES** and **NO** vote on the current application before the ruling. Each viewer can change their vote. Each net vote changes approval odds by eight percentage points up to 25 points either way, subject to overall limits. Guaranteed entries bypass voting.
- **Approved** earns a numbered citizen ID. A **30 second pass** lets the visitor wander with a countdown. **Back in line** gives one more hearing after up to two others. **Denied** sends the character bouncing away. **Town jail** brings down the bars. A jail gag does not affect a TikTok account.
- Three distinct **APPEAL** votes can bring a rejected applicant back with guaranteed approval, or move a waiting applicant to the front if there is no rejection. The appeal desk reopens after three final decisions.
- Likes lift the queue and fill the coffee meter. A full cup raises approval odds for 25 seconds. The officer thanks each viewer at 100-like milestones. Greetings and thanks can be grouped or dropped when stale.
- A completed gift gives a priority gold pass. Every fifth completed gift opens a **GOLDKEY** claim. A gift streak counts once at its end. These are Pebbleton's rules.
- **SEAL** builds ink or claims a gold pass at 60–99 ink. Three **OPEN** or **CLOSED** votes shift gate policy for 45 seconds. Three **FORMSTORM** votes can trigger a paperwork emergency. Three different viewers must type **FILE** within eight seconds to clear it. **HELP** displays a hint.

## Voice, privacy and cost

Windows David reads applications locally. The officer uses Fish Audio S3 Pro through OpenRouter and can use Windows Zira if the provider is unavailable. Only fixed generic lines can be saved for speech reuse. Voice in practice and paid fallback are off by default. **Voice providers & privacy** includes the optional paid Kyla fallback. Turning off Fish selects AssemblyAI Kyla directly when configured. Paid voice use can accumulate continuously during idle narration.

**AI town laws** requests jokes and occasional prompts from OpenRouter free chat models. Requests include a filtered rule excerpt or a coffee level. The game computes every verdict locally. If a reply is late, unrelated or unavailable, the game uses local jokes. Speech providers receive the lines they speak, which may contain a name or a rule excerpt. Filters are imperfect. The host can clear speech or turn narration off at any time. Captions work with audio disabled. Caption timing is estimated from each clip's duration.

On Windows, use the optional **Set Router Key.cmd** and **Set Voice Key.cmd** scripts in [local/reef](../reef/) to configure the shared credentials. The server reads the existing encrypted local Windows credentials for the current account, or the OPENROUTER_API_KEY and ASSEMBLYAI_API_KEY environment variables. No keys are required in a file in this folder. Preferences and reusable host audio live under %LOCALAPPDATA%\Pebbleton. Citizen counters and fan ranks are kept in browser storage for each handle. Network access is required for TikTok and external AI services.

See [Art prompts](Art%20prompts.md) for the original square and lettering. Run `npm test` for offline checks.
