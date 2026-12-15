# Reef Rush voice host

Open [LIVE Studio](http://127.0.0.1:8766/) and look for **Voice host**. Keep one [game source](http://127.0.0.1:8766/play) open. The game plays the host. Capture its audio once in your streaming software. **Test voice** plays only in the dashboard.

## On air

- **Fill quiet moments** runs live commentary, quick challenges and quizzes. The pause slider controls the minimum wait between host lines. Generating fresh audio can add time.
- **Read chat** reads a filtered viewer name and comment. **Reply to chat** adds game answers and short conversational replies when the queue has room. Commands like FISH, DASH and DANCE play silently. The host can explain how to use a command.
- Viewer messages, welcomes, gifts, personal like milestones, food waves and major game events interrupt commentary. Routine swimming, background hunts and individual taps let the host finish.
- **Clear speech** stops playback and delays commentary for eight seconds. Switch **Voice host** off for silence. **Speak in practice** is optional and can make provider requests even without a LIVE.
- The played count advances when the game reports that an audio clip finished. If the count advances and viewers hear nothing, check the game source's mixer meter and its stream audio routing. If the player is blocked, click inside the game once.

## Providers and privacy

Under **Voice and AI providers**, Fish Audio S3 Pro on OpenRouter provides speech. Only fixed, reusable lines are saved to the local host-audio folder. If Fish is unavailable, saved lines can fill quiet moments. Paid AssemblyAI Kyla can cover other lines when fallback is enabled. Turning off Fish selects Kyla for all speech.

Free OpenRouter chat models receive filtered comments, brief same-viewer context and anonymous game statistics. They can suggest spoken replies and occasional jokes. They cannot post, send gifts, change scores or control the game. Disable free chat to keep reply composition local. Voice providers still receive lines to speak, including names and chat if enabled. Filters can miss inappropriate content. Turn off **Read chat** to stop reading and answering viewer messages.

To replace an exposed key, use **Set Router Key.cmd** or **Set Voice Key.cmd**. These save encrypted credentials for the current Windows user outside the served game folder. Restart the server after replacing keys and reconnect from LIVE Studio. Use **Start Reef Rush.cmd** to start a stopped server.
