# Ramwong Fair — TikTok LIVE Game

A retro Thai temple-fair dance floor: every commenting viewer
becomes a dancer with their photo and name, the chat requests the
songs, and a party-energy meter drives celebrations.

## How to play (viewers)

- **Any comment** — joins the dance floor as a dancer (on the
  stage if one of the 12 stage spots is free, otherwise on the
  floor in front of it). At most 30 dancers are shown on screen;
  the rest dance in the scrolling dancer list. A dancer who left
  the screen moves back on stage when a spot opens.
- **Song request** — comment a song title (one from the playlist)
  or `song <title>` for any title. One request per viewer per
  song; the most-requested song plays next, ties go to the
  earlier-requested title. With no requests, the playlist rotates.
- **❤️ Likes** — every 25 likes = +1% party energy (batched).
- **🎁 Small gift** — a random dancer gets the spotlight (gold
  outline, 6s) plus a confetti burst.
- **🎁 Medium gift** — stage lights change colour (default; see
  judgment calls). Costume-change mode is one setting flip away.
- **🎁 Large gift** — fireworks + +25% energy.
- **🔁 Share** — +5% energy. **➕ Follow** — joins the floor
  wearing a flower garland 🌸.
- **Join** — walks in at the fair entrance (cosmetic).

## The loop

A song plays → dancers dance, energy moves with likes, shares and
gifts and decays over time → song ends → the most-requested song
plays next. Hitting 100% energy at any moment triggers a
celebration (fireworks, confetti, faster dancing); energy settles
at 60% after it. Every 5th song is a **grand finale** with every
dancer on the stage.

## Edge cases

- **Empty room** — four AI house dancers (Nok, Dao, Pim, Chai)
  keep the floor moving; energy decays slowly and never below a
  20% floor while no real dancer is on the floor.
- **Song-request spam** — one request per viewer per song; a
  repeat vote for the same title is ignored.
- **Disconnect** — the song timer and energy decay freeze; both
  resume on reconnect.

## Streamer controls

Edit the `SETTINGS` object at the top of `game.js`: dancer cap and
stage spots, likes-per-energy, share/large-gift energy, decay
rates and the empty-room floor, celebration threshold and length,
song length, grand-finale interval, medium-gift mode, the playlist,
AI house dancers, light colours.

## How to test

```bash
bash tests/run-all.sh 049-ramwong-fair
```

Or open `http://127.0.0.1:8901/games/049-ramwong-fair/?sim=1` and use
the simulator panel.

## Test sequence (`tests/sequences/049-ramwong-fair.json`)

Covers: join, comment spawns a dancer, two `song Lotus Bloom`
requests (one per viewer) plus a playlist-title request, likes
(energy), small / medium / large gifts (spotlight + confetti,
lights change, fireworks + energy), share, follow (garland
dancer), more comments and likes. The short test song (9s) ends
inside the harness window, so the sequence also proves the
next-song pick (most-requested Lotus Bloom wins) and the song
counter advancing.

## Judgment calls

- **Song length is 9s in the test default** (`songLengthMs:
  9000`) so the harness sees a song end and the next-song pick;
  the real stream value is 2.5 min — set `songLengthMs: 150000`.
  Celebration is 8s (real 15s).
- **Medium gift does two opposite jobs** in the prompt ("stage
  lights change / costume change"). Default is **lights change**;
  set `mediumGiftMode: 'costume'` and the same gift swaps every
  dancer's outfit instead. Documented here, one setting flips it.
- **Bare song-title comments** only count as requests when they
  match a playlist title exactly; anything else needs the `song
  <title>` prefix, so ordinary chat never accidentally requests a
  song.
- **Energy at song end:** the prompt says energy at song end
  decides the celebration tier, and separately that hitting 100%
  triggers a celebration. This build triggers the celebration the
  moment energy hits 100% (any time), which covers both readings
  — a song ending at 100% celebrates immediately too.

## Deviation from the prompt

The prompt recommends Unity/Godot for 3D dancers. This build is
**original canvas art**: a dusk temple fair (rotating ferris wheel,
tiered temple, string lights, market stalls) with a curtained stage,
live band, and detailed ramwong dancers (sabai sash, patterned sinh,
curved arms, blinking faces, garlands, spotlight cone, confetti /
firework / music-note particles) — no external assets, works fully
offline. Viewer photos, when present, draw as the dancer's face.

## Depth systems

Exact chat words (case-insensitive; anything else is a normal comment
that still joins the floor and builds the drum +3, once per viewer per
5s; likes +1 drum per 10 capped 25, gifts +8/+12/+18 by tier):

- **🥁 DRUM** — klong-drum charge meter: at 60–99, DRUM fires +15%
  energy + a random spotlight; charge hitting 100 unspent is a tempo
  blowout (−20%). Charge resets either way.
- **🏮 LANTERN vs 🌸 GARLAND** — binary vote, switchable, first to 3
  sets a 45s fair mode: LANTERN makes every energy gain ×1.5;
  GARLAND halves energy decay and every energy loss.
- **🌧️ RAIN → ☂️ UMBRELLA ×3** — monsoon rain arrives periodically
  (first ~50s, then ~60s, needs real dancers and ≥30% energy) or by
  chat RAIN (20s cooldown, ≥30% energy). Three distinct UMBRELLA
  comments within 10s ride it out (+8%); expiry soaks the floor (−20%).
- **🎤 ENCORE ×3** — comeback: when energy crashes 20+ below a 60+
  peak (and ≤55%), three distinct ENCORE comments bring the band back
  (+25%). Once per crash — it stays open across songs and re-arms
  only when energy recovers to 70+ through other gains; peak
  re-bases after a celebration settles.
- **🌼 GOLD** — every 5th gift drops a Golden Garland (max 3 pending);
  first GOLD claims +15% energy, a garland + spotlight for the claimer,
  and a shield that absorbs the next energy loss.
- **🏆 Fair Crew ranks** — XP for participation (comment 1, vote 2,
  share 3, umbrella/follow/small gift 5, medium gift 8, drum/encore 10,
  gold 15, large gift 20); titles Fair Guest → Floor Dancer (10) →
  Lantern Bearer (25) → Stage Star (50) → Ramwong Legend (100),
  persisted in localStorage, cleared by reset.

Trigger words are no-ops during a celebration (charge still builds,
capped at 99). One 48px depth strip under the header shows drum /
vote / rain-encore-gold context / top Fair Crew rank. Proof:
`node tests/depth-049.mjs`.
