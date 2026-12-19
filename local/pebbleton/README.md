# Pebbleton • Town Hall LIVE

## Start from the shared dashboard

Launch **Start LIVE Studio.cmd** in the repository and select [121 · Pebbleton](http://127.0.0.1:8768/#121-pebbleton). In practice, turn on **AI voices** and wait for Ready. Select **Run demo** for a jury vote and a gift parade. If the browser asks for audio permission, click inside the output.

Set **Voice speed** between 1.00× and 1.60×. The default is 1.30×. A backlog can add up to 0.14× on the next line, capped at 1.60×. The counter shows waiting lines, how many of those already have audio, and completed playback. Two voice requests can run at once. The stage plays one clip at a time and gives hearings priority after the current sentence. A bad clip can be skipped. The queue holds up to 24 pending lines, groups quick joins, favors gifts and 100-like milestones, and discards stale messages.

Select **Town Post** to try a newspaper round. **KEEP** and **SCRAP** change the result. Three readers earn a coffee bonus. Chat can request the next issue with **FACT**. The Post can also start automatically in a quiet square. The fixed headlines, replies, tally reactions and results use local scripts. The shared studio reuses their audio during the session. The hosts also rotate through 16 short town jokes between events.

For a show, open [the clean game](http://127.0.0.1:8768/play) as a 1080 × 1920 OBS browser source with audio before you connect. Choose **Connect** with the public TikTok LIVE channel and enable **AI voices** again. Opening or closing the output restarts the scene. Changing channels or games clears the voice session. Leave the dashboard out of the capture.

The camera follows the applicant, reverses to Officer Stamps, cuts overhead for the animated seal, then returns to the square. Choose **Fixed camera** at any time for the wide view. The game also honors the browser's reduced motion setting. The [standalone practice game](http://127.0.0.1:8768/games/121-pebbleton/?sim=1&camera=fixed) accepts the same option as a URL parameter.

## Chat voices and market games

Try `Pip: hello!`, `Mochi: how much XP do I have?` or `Bolt: my printer just sneezed` as practice comments. Wait a few seconds between lines. The first two invite replies. The robot just delivers the joke. Start with `In this town` to submit a law, as in `Pip: In this town, ducks need library cards`. A name without a chosen character gets a consistent voice. Repeated, unsafe or late messages may be skipped.

Select **Star Shuffle** or **Cake Club** under Controls. In chat, use **CUPS** to follow a star, then guess **RED**, **BLUE** or **GREEN**. Use **BAKE** to mix a cake with **STIR** and pick **BERRY** or **CHOCO** frosting. See the [market rules and XP](../../games/121-pebbleton/README.md#market-games) for timing and scoring. The game keeps the results locally.

## Night Watch

Try [a solo case](http://127.0.0.1:8768/games/121-pebbleton/?mystery=1) with a mouse, touch or number keys. To rehearse with narration, select **Start mystery** in the shared studio after enabling the voices. Use **1**, **2** or **3** to test votes. Fill in **Viewer** to reuse a name or leave it blank to cycle through viewers. The practice button skips the cooldown.

On LIVE, a viewer types **MYSTERY**. The town finishes the current hearing or storm first. The Advocate reports the theft and rules out a hat. Officer Stamps rules out an object after about eight seconds. Fifty likes or a gift can bring this clue forward. Both clues appear on screen even with speech disabled. Viewers type **1**, **2** or **3** for the suspect with neither clue. Their final choice counts. The Advocate calls for last guesses, then the officer reveals the culprit after 20 seconds and recognizes the first solver.

The first correct final guess gets 15 XP and the other correct guesses get 10 XP each. Changing a vote updates its place in the order. The case uses a local puzzle generator and fixed voice lines. A language model cannot change the evidence or the scores. With narration enabled, the speech provider can receive the first solver’s filtered display name. Ordinary rules and gifts stay in line during the case, and the town timers resume after the reveal. The next case becomes available 90 seconds later.

## Dedicated Pebbleton Studio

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

- A proposed rule puts the viewer in line for a town entry pass with their name, photo or initial, rule, job, visit count and a pass number. Greetings, questions and messages starting with **SAY** use the chat voices. The ordinary queue holds 12 and a viewer can have one ordinary application at a time.
- A guest can read up to 17 words of the viewer’s proposal. The advocate makes a case for the rule. Officer Stamps gives a condition or objection that fits the verdict. The original proposal stays on the pass. Repeated words are shortened. Three identical consecutive applications trigger an echo gag. Commands stay out of the speech queue.
- **YES** and **NO** vote on the current application before the ruling. Three or more unanimous YES votes pass a law. Unanimous NO votes from three or more viewers give a 30-second visit. If both sides have votes, or fewer than three people vote, the normal odds apply. Each viewer can change their vote. Each net vote changes approval odds by eight percentage points up to 25 points either way, subject to overall limits. Guaranteed entries bypass voting.
- **Approved** earns a numbered citizen ID. A **30 second pass** lets the visitor wander with a countdown. **Back in line** gives one more hearing after up to two others. **Denied** sends the character bouncing away. **Town jail** brings down the bars. A jail gag does not affect a TikTok account.
- Three distinct **APPEAL** votes can bring a rejected applicant back with guaranteed approval, or move a waiting applicant to the front if there is no rejection. The appeal desk reopens after three final decisions.
- Likes lift the queue and fill the coffee meter. A full cup raises approval odds for 25 seconds. The officer thanks each viewer at 100-like milestones. Greetings and thanks can be grouped or dropped when stale.
- Every 100 likes or a completed gift starts a 15-second parade. Type **WAVE** once per person. Three distinct viewers light the stars, launch fireworks and add 25 coffee while the cup is filling. Each participant earns five XP. A new gift refreshes a parade in progress and preserves the stars. Gifts of 100 and 500 coins add bigger displays.
- A completed gift gives a priority gold pass. The desk holds up to 12 ordinary applicants and 64 total places. At capacity, extra priority passes are banked for a later rule. Every fifth completed gift opens a **GOLDKEY** claim. A gift streak counts once at its end. These are Pebbleton's rules.
- **SEAL** builds ink or claims a gold pass at 60–99 ink. Three **OPEN** or **CLOSED** votes shift gate policy for 45 seconds. Three **FORMSTORM** votes can trigger a paperwork emergency. Three different viewers must type **FILE** within eight seconds to clear it. **HELP** displays a hint.

## Voice, privacy and cost

On the shared dashboard, AssemblyAI Audrey voices the advocate and Kyla voices Officer Stamps. This can use paid credits, including idle commentary. On Windows, local David and Zira voices are backups. In the dedicated studio, Windows David reads applications when Fish is selected. The officer uses Fish Audio S3 Pro through OpenRouter and can use Windows Zira if the provider is unavailable. Only fixed generic lines can be saved for speech reuse. Voice in practice and paid fallback are off by default. **Voice providers & privacy** includes the optional paid Kyla fallback. Turning off Fish selects AssemblyAI Kyla directly when configured. Paid voice use can accumulate continuously during idle narration.

With AssemblyAI, Pip uses Eve, Mochi uses Buford and Bolt uses George with a robot effect. These guest lines can use additional credits. With Fish selected, the dedicated studio tries local Windows voices first for guests.

**AI advocate & officer** enables separate [role instructions](host.mjs) using OpenRouter free chat models. The advocate defends a specific detail. The officer considers the same rule and the argument. Requests can include a filtered rule excerpt, the selected argument, a short open-ended question or the coffee level. The game handles scores, elections and verdicts locally. Late or irrelevant replies can fall back to scripted lines. Speech providers receive the lines they speak, which can include a name, comment or rule excerpt. Filters are imperfect. The host can clear speech or turn narration off at any time. Caption timing is estimated from each clip's duration.

On Windows, use the optional **Set Router Key.cmd** and **Set Voice Key.cmd** scripts in [local/reef](../reef/) to configure the shared credentials. The server reads the existing encrypted local Windows credentials for the current account, or the OPENROUTER_API_KEY and ASSEMBLYAI_API_KEY environment variables. No keys are required in a file in this folder. Preferences and reusable host audio live under %LOCALAPPDATA%\Pebbleton. Citizen counters and fan ranks are kept in browser storage for each handle. Network access is required for TikTok and external AI services.

See [Art prompts](Art%20prompts.md) for the original square and lettering. Run `npm test` in this directory for offline checks. From the repository root with Playwright installed, run `node tests/pebbleton.mjs` for the mock voice, camera, crowd and OBS browser-source tests.
