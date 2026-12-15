# 121 Pebbleton — Comment Your Rule

Recreation of the town-gate format studied 2026-12-11
(`LIVE_STUDY_PEBBLETON_2026-12-11.md`, whatifhistory.yt's Pebbleton
live — mechanics only, all art/lines original). Comment is the
input; gifts are the upsell, never the gate.

## How viewers play
- **Comment a rule** — "in this town, everyone ___ except me"
  (any comment works; the prefix is optional). Your blocky citizen
  (PFP head when a photo is available, name tag above) walks the
  queue to Officer Stamps' desk at the town gate.
- **ENTRY FORM** card: sequential form No., your PFP + name, your
  rule quoted, and a generated **WANTS TO BE** job (keyword topics
  + template bank, 100+ titles: Chief Sneeze Inspector, Deputy
  Soulmate Director, Head of Superpower Affairs…).
- **Officer Stamps judges** in the subtitle bar with templated
  lines referencing your exact rule and job. Voice via the engine
  TTS bus, **default off** (🗣 button or `?host=1` panel).
- **APPROVED** → stamp slam + citizen ID card (citizen No., job,
  date, signed Officer Stamps); you walk into town and join the
  wandering townsfolk. **DENIED** → spring-launch gag.
  **Suspicious rules → TOWN JAIL.**
- **Likes buy coffee**: taps fill the officer mood meter; full =
  25 s COFFEE TIME approval window with countdown banner.
- **Any gift = skip the line**: ⚡ SKIPPED THE LINE tag, jumps the
  queue, guaranteed approval, **gold ID card**, crown. Gifting
  without a rule creates one for you.
- Join/follow/share spawn ambient townsfolk + hearts.

## Depth systems (exact-match single words, never queued as rules)
Any other comment is a rule; these seven words are intercepted before
rule enqueue, so they never get a form, verdict, or read-aloud:
- **SEAL / stamp ink**: SEAL pumps ink (+6, 5 s/viewer); rules +3,
  likes +1/10, gifts +6/+10/+14 by tier, follow/share +5. At 60–99
  SEAL claims the **Town Seal**: front of queue + guaranteed approval
  + gold ID (banked if you have no rule yet). At 100 unspent the ink
  **spills**: coffee mood halves (floored at 0) and coffee time ends;
  citizens/counts/queue/paid skips are safe.
- **OPEN / CLOSED gate vote**: first to 3 distinct (switchable) sets
  the gate for 45 s — OPEN approval +12 pts but judging ×1.15 slower,
  CLOSED −12 pts but ×0.75 faster. Guaranteed approvals unaffected.
- **FORMSTORM → FILE**: 3 distinct chanting FORMSTORM (or periodic
  while anyone waits) buries the desk and pauses the gate; FILE ×3
  distinct in 8 s clears it (+10 ink, coffee +15), else it bites
  (ink −15, coffee −20, both floored at 0, coffee time ends).
- **APPEAL ×3 comeback**: opens for the latest denied/jailed viewer
  (re-queued at the front, guaranteed, normal ID) or the back of a
  4+ queue (lifted to front, guaranteed), once per council session —
  re-armed after 3 further verdicts.
- **GOLDKEY**: a Golden Key drops every 5 gifts; claiming it gives
  front/banked + guaranteed + gold ID + a shield vs the next ink
  spill or formstorm bite.
- **Town Hall XP**: rules/votes/filing/appeals/claims/gifts/follows/
  shares earn XP; ranks Visitor → Newcomer (10) → Resident (25) →
  Town Regular (50) → Honorary Mayor (100), persisted in
  localStorage. One 48 px depth strip sits below the header.

## Scene
Canvas town: Bakery/Toys foreground shops (striped awnings, flower
boxes), Café/Books back row, PEBBLETON arch, bunting, lamps,
apple trees, jail cell, spring pad, barrier queue, cobblestone
plaza filling the TikTok chat zone. Prompt + subtitles sit above
the chat inset (bottom ≤1400) and clear of the action rail.

## Run it
Open `index.html` as a 1080×1920 browser source. `?sim=1` demos
itself (sample rules every ~5 s + likes/gifts) with the simulator
panel; `?host=1` (or H) opens the host panel (pause, multiplier,
manual triggers, TTS toggle). Form/citizen numbers and totals
persist across sessions. Real TikTok events need a connector —
see `../../docs/CONNECTOR.md`.
