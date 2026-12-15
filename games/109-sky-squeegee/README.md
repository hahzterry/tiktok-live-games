# 109 Sky Squeegee

Clean the dirty glass facade of an office tower — or sabotage it. The
big counter shows dirt left; the lit office (desks, people, lamps)
appears behind the glass as the dirt mask clears. Dirt to 0 = facade
clean, celebration, next building loads. No hard loss: sabotage adds
dirt back. Session score = facades cleaned + dirt added today.

## How viewers play
- **First comment** per viewer per facade leaves a named smudge on the
  glass (cap 14, oldest fades). Later comments show in the feed.
- **Gifts clean by tier:** small = 🧽 sponge patch, medium = 💦
  pressure washer blast, large = 🌧️ rain over the whole facade.
- **Sabotage steer:** comment `MUD`, `PIGEON`, `SAND` or `GUM` before
  gifting and that gift sabotages instead — pigeon splat / mud ball /
  sand storm re-dirty the glass, gum sticks the blade (25% clean rate,
  capped, never stacks past 10 s). `HELP`/`SPONGE`/`WASH`/`RAIN`
  steer back to a specific help item. The steer is spent on one gift.
- **Likes:** every 100 = light rinse patch. **Share:** brief rain
  rinse. **Follow/join:** sparkle with your name on the glass.
- **Streamer:** drag the squeegee (mouse/touch), arrow keys, `R` rain,
  `N` new facade. The auto-squeegee fallback sweeps unattended and
  streamer input pre-empts it for 5 s; gifts never trigger it.
- **🫧 FOAM** — foam charge rises from plain chat, FOAM pumps, likes,
  gifts, shares and follows; at 60–99 FOAM claims it: a foam cannon
  rinses the whole facade and strips gum off the blade. At 100 unspent
  a **foam flood** gums the blade 3 s and re-dirties, capped at the
  facade's starting dirt (never dirtier than it loaded); queued paid
  gifts are never touched.
- **✨ POLISH / 💦 BLAST** — tactic vote, first to 3 distinct, 45 s:
  polish = blade ×1.6, sabotage dirt ×0.7; blast = help gifts ×1.5
  reach, blade ×0.85, sabotage dirt ×1.25.
- **🌪️ DUST vs 🪟 SEAL** — 3 viewers chanting DUST (or a periodic dust
  storm) vs SEAL ×3 in 8 s (+10 charge), else charge −15 and dust
  re-dirties (capped at starting dirt).
- **📣 SHINE** — when saboteurs knock a facade that was 35%+ clean back
  down 20+ points (or 250+ dirt added while still ≤20% clean), SHINE
  ×3 rinses the facade and strips gum, once per facade.
- **🏅 GOLD** — every 5 gifts a golden squeegee appears; GOLD claims
  it: shield vs the next foam flood/dust bite, a polish rinse, gum
  stripped.
- **🏆 Sky Crew XP** — Rookie → Glass Hand → Facade Pro → Tower Captain
  → Sky Legend, persisted across reloads. Depth words exact-match and
  are checked before steer/smudge handling; none collides with
  MUD/PIGEON/SAND/GUM/HELP/SPONGE/WASH/RAIN, so they never steer a
  gift and never leave a smudge.

## Judgment calls / defaults
- **Opposite-job tiers:** help and sabotage items share the same value
  tiers in the prompt. Default `giftMode: 'keyword'` — unsteered gifts
  help, a steer comment flips the next gift to sabotage (viewer agency,
  paid gift never wasted). Flip `giftMode` to `'alternate'`, `'help'`
  or `'sabotage'` in SETTINGS to change the default entirely.
- Sabotage is paced by a per-second re-dirty budget; excess waits in
  the FIFO queue and still lands (paid gifts never drop, including
  gifts sent during the celebration — they apply to the new facade).
- No fail state (prompt default); optional `facadeTimerMs` adds a
  shift-over ending. Counter shows units; `dirtDisplay: 'percent'`
  flips it. Test-shortened: ceremony 3.2 s (real 15 s). Seeded dirt
  patterns (`rngSeed`, flippable to random) for a deterministic test.
- State (facades, dirt added, boards, the dirty glass itself) persists
  30 min across disconnects/reloads.

## Deviation
Prompt asks for a realistic 3D facade with a fluid dirt mask. This is
a canvas stand-in: 12×16 dirt-mask grid over a drawn lit office,
emoji/CSS art, engine synth audio only, fully offline.

## Test
`bash tests/run-all.sh 109-sky-squeegee` — sequence smudges, steers a
pigeon and a gum sabotage, washer/share/like-rinse help, then three
rain gifts clean the facade into the celebration and the next facade
loads with queued gifts applied.
`node tests/depth-109.mjs` — depth proof: FOAM claim/flood boundaries,
POLISH/BLAST vote, DUST vs SEAL + expiry, SHINE comeback + re-arm,
GOLD shield, crew XP persistence, core loop unchanged, screenshots in
`tests/screenshots/depth/109-*.png`.
