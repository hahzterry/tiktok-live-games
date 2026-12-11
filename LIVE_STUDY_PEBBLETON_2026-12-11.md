# Live study 2026-12-11 — "Pebbleton / In this town… comment your rule" (whatifhistory.yt)
Captured 5:00 live, 21 frames @15s vision-read. Frames: ~/workspace/your_files/town-live-frames.png

## Core loop (recreate this)
1. Viewer comments a rule: "in this town, everyone ___ except me" (title prompt).
2. Their blocky 3D citizen walks to Officer Stamps' desk at town gate.
3. ENTRY FORM card top-left: "PEBBLETON · ENTRY FORM No. 0647" sequential, PFP+name, their rule quoted, "WANTS TO BE: <generated job>" (Town Party Star, Chief Sneeze Inspector, Official Girlfriend Inspector, Deputy Soulmate Director, Royal Tier Advisor, Professional Except Expert, Head of Superpower Affairs...).
4. Officer Stamps (glasses, blue uniform, desk with stamp + bell + red/green buttons) reads rule aloud (subtitle bar bottom, his name tag), reacts with AI-generated witty judgment referencing the rule text specifically.
5. Verdict: APPROVED (green stamp, citizen ID card: name, citizen No. 003004, job Minister of Kindness, signed Officer Stamps, date) → walks into town / DENIED / town jail for suspicious rules.
6. Next citizen. ~15-20s per viewer, forms 0647→0665 in 5 min.

## Systems
- **Comment = input**: zero gift needed to play; rule text is the content. Endless UGC comedy.
- **AI officer dialogue**: every verdict personalized to rule ("Everyone has a soulmate except you? That's a solid rule. I'd sign it myself. Come on in!" / "Oh, so every huss except you? Something about you seems suspicious. Straight to town jail!"). Subtitles + presumably TTS voice.
- **Generated job title** from rule — collectible identity, screenshot bait.
- **Citizen ID card** ceremony (like army enlistment card): numbered, dated, signed, APPROVED stamp.
- **Skip the line**: some forms tagged "SKIPPED THE LINE" (gift perk); officer calls it out ("A line skipper, huh?").
- **Mood/coffee meter**: top banner "Tap the screen to buy the officer a coffee" / "Great mood! More people get in (21s)" / "COFFEE TIME! The officer is in a great mood: more people get in!" — likes/taps fill mood → higher approval rate window. Monetizes free input.
- **3D blocky town**: cobblestone street, Bakery/Toys shops striped awnings, bunting, queue of citizens behind barrier, townsfolk wandering. Camera mostly fixed on desk, occasional wide shot (citizen launched on spring = denial gag).
- **Citizen variety**: skin tones, hair, hats, outfits randomized per viewer; name tag above head.
- Sequential form numbers + citizen numbers = progress/FOMO.

## Recreate spec for our engine (game 121 candidate)
- Theme: town gate officer. Input: comment keyword "in this town..." or any comment = rule.
- Queue walk-in (pass16), PFP-head or blocky body + name tag.
- Entry form card (pass16 ceremony card) with generated job from rule keywords (template bank + rule noun extraction; AI optional).
- Officer mascot speech + subtitle bar with templated witty verdicts referencing rule; approve/deny/jail weighted by mood meter.
- Likes fill coffee/mood meter → approval window banner + countdown.
- Gift = skip line tag + guaranteed approve + gold ID card.
- Citizen ID card on approve (numbered, dated, stamp slam).
- Ambient town: shops, awnings, wandering citizens, bunting.
- TTS officer voice (engine TTS bus, default off host toggle).

## Limits
Audio/TTS not transcribed; gift prices unknown; approval-rate numbers inferred from banners; backend (comment connector) still our missing piece — sim mode first.
