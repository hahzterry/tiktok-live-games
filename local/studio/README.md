# TikTok LIVE Games Studio

One room, one game and one stream output. Switch between all 123 games without changing the browser source. Viewers can vote on the next game.

## Start the studio

Install Node.js 22.13 or newer. Keep the entire checkout together and double-click **Start LIVE Studio.cmd** in the main folder on Windows. The launcher installs the locked dependencies on first use. You can also start it from a terminal.

```sh
cd local/studio
npm ci --ignore-scripts
npm start
```

1. Open the [dashboard](http://127.0.0.1:8768/) and choose a game. Under **Controls**, try a sample comment, 100 likes, a practice gift or **Run demo**. Leave the practice name empty to rotate names for group challenges.
2. Use **Copy OBS URL** to add [the output](http://127.0.0.1:8768/play) as a 1080 × 1920 browser source. Keep it loaded across scene changes. For window capture, use **Open output** instead. Capture the game and its audio, keeping the controls private.
3. Open the output **before** connecting. One window runs the game at a time. Opening or closing the output loads the game again, so an in-progress round can restart. With output active, the panel displays its event monitor and controls the same running game.
4. Start a public TikTok LIVE from your streaming software. Paste a username such as `@example.live` or its public TikTok LIVE link. Select **Connect** and wait for **Live**. The studio listens to public events. It cannot start a broadcast or grant access to a private room.
5. Select another game or use the arrow keys. The room connection and session scores carry over. To change rooms, enter a different username and choose **Switch channel**. This clears the queue, poll and session leaderboard. Each channel has separate progress and fan saves in the rendering browser.
6. Select **Disconnect** to practice again. Stop the server with Ctrl+C when finished. The browser source and dashboard connect only to the local server on this computer.

## Find a control

- **Game library** keeps the current title at the top of the unfiltered list. Press `/` to search, star games to save them, or use the filter button for genre and sorting. Collapse the library for more preview space. On narrow windows the library moves to a tab below the game.
- **Controls** shows the session counters, instructions, game-specific features, practice events and next-game voting. **Game ready** refers to the renderer. Look for the TikTok username and **Live** at the top to verify the channel connection. Practice tools disappear when you connect.
- **Activity** shows joins, follows, shares and gift coins. Filter the last 50 game events by type or expand **Game diagnostics** to inspect the engine. The log is specific to this tab. Session counters stay with the running server.
- **Settings** applies changes immediately. Choose **This game** to customize one title. Use **Global defaults** for all games without custom settings.
- The speaker button under the preview mutes game audio, including when OBS owns the output. Use **Hold events** if you need to buffer incoming interactions. Switching games during a stream or with an open output asks for confirmation. Chat vote winners still switch automatically.

## Run a show

For [Pebbleton](../pebbleton/README.md), open [game 121](http://127.0.0.1:8768/#121-pebbleton) and turn on **AI voices** after connecting. **Run demo** runs a jury hearing and parade in practice. **Start mystery** rehearses Night Watch. **Star Shuffle** and **Cake Club** start [market games](../../games/121-pebbleton/README.md#market-games). **Fixed camera** keeps the entire scene on screen. OpenRouter can receive filtered proposals, the advocate's argument and short open-ended questions. AssemblyAI speaks host and guest lines including filtered viewer comments and names. These can use paid credits. Game and channel changes stop the voices.

Use **Voice speed** to adjust both speakers. Playback starts at 1.30× and speeds up slightly when several messages are waiting. The audio queue shows how many lines are ready to play. In practice, choose **Town Post** and vote **Keep** or **Scrap**. Leave the viewer name blank to rotate sample voters.

For [Midnight Manor](../../games/046-midnight-manor/README.md), select game 046, connect your channel and click **Enable AI host**. Nell can answer filtered viewer questions and choose a bonus for each hunt. Enable it separately in practice to try the voice. OpenRouter and AssemblyAI use local credentials and may consume credits. Changing channels or switching to another game turns this feature off.

- **Vote on the next game** offers two games for 30 seconds. Viewers type `!1` or `!2`. The latest vote per account counts. Those commands stay out of the game. The winning game opens automatically. Ties and empty ballots keep the current game. You can cancel any vote.
- **Hold events** temporarily buffers incoming gameplay while the round keeps running. Votes continue to count. **Release** sends the waiting events. The buffer combines consecutive taps from a viewer and holds 1,200 entries, prioritizing gifts. A counter reports any discarded entries.
- **Session points** reward participation across games. Ten likes earn one point, chat earns two points every two seconds, and a follow, share or completed gift earns three points. Gift streaks count when complete. The dashboard shows raw engagement counts.
- **Crowd challenges** use real game commands. Three different viewers in 20 seconds unlock a bonus. Most games give 15 seconds of double like power. The studio preserves real counts. Every 100 likes can trigger a themed celebration. Add `?classic=1` to a standalone game URL to disable the challenge layer.
- **Voice** is optional. The TTS switch uses the rendering browser’s speech engine for short tips and callouts. Voice support depends on browser audio permissions. The dedicated [Reef Rush](../reef/Voice%20host.md) and [Pebbleton](../pebbleton/README.md) launchers retain their specialized AI hosts.
- **Reef Rush** has an optional Shark King gift threshold in this dashboard. A completed gift streak counts by combined value. Change the threshold before connecting if you want a different trigger.

## Special challenges

| Game | Viewers can try |
| --- | --- |
| Team Clash | Three teammates use `A GO` or `B GO` to double automatic fighter damage for 12 seconds. |
| Vault Vacuum | Vote `GOLD`, `BILLS` or `GEMS` to add 40 pressure. Each 100 likes also reveals a vault for three `KEY` votes. |
| Phone Flip Parkour | Three pilots steer or flip together to restore 30% battery, add style and enable 15 seconds of auto-balance. |
| Ball Vacuum | Aim together or use `SHAKE` to clear up to eight unshielded balls and double suction. |
| Hill Rush | Call `SHORT`, `MID` or `LONG` to give the driver fuel and a nitro jump. |
| Live Printer | Type `STAMP` or `FOIL` to fix a jam and double loyalty punches. |
| Gold Magnet | Aim `LEFT`, `MID` or `RIGHT` to clear heat, stop overheating and double the pull. |
| Flag Wars | Send a supported country or flag to launch a parade. Repeat your country to earn double reinforcements. |
| Wild Grass Trimmer | Type `FLAG`, `ME` or `PATCH` to grow flowers on the flags. Each flag speeds up trimming by 10%, up to 3×. |
| Animal Run | Name a country or send a flag to start a relay. Supported runners speed up, with a bigger boost for runners further behind. |
| Midnight Manor | Pick `1`, `2` or `3` to hide. Try `1 WIZARD` for a hat or `SAVE` for a rescue. Win three keys in five hunts to play the musical vault. **Practice treasure vault** resets the current practice hunt and starts an unscored bonus. |
| Reef Rush | Use `FISH`, `DANCE` or `CHEER` to give the current school 15 seconds of protection against hunting. |
| Pebbleton | Submit a law. Three unanimous votes can pass it with `YES` or grant a visit with `NO`. A gift or 100 likes triggers the `WAVE` parade. Type `MYSTERY` for Night Watch. Use `1`, `2` or `3` to guess the suspect. Request a headline with `FACT`, then vote `KEEP` or `SCRAP`. |

## Troubleshooting and checks

A single control tab and one output are supported. If a window is already open, close it before moving to another. The connector can be limited by TikTok, room visibility, region or the signing service. An optional `EULER_API_KEY` is read from the server environment. Keep credentials outside the checkout. Browser practice requires no API keys.

Run `npm test` here for local checks. With Playwright installed, use `node tests/studio-games.mjs` and `node tests/studio-output.mjs` from the repository root. Both run against fake rooms on separate loopback ports. The first opens each game in number order. The second drives an actual 30-second vote, channel changes, and a separate output browser.
