# David's Arcade — collection notes

Built 2026-11-28 at David's request, relayed by Steven: Flynn has an arcade,
so David asked for one of his own, stocked with Shardstorm, Bug Hunt, and the
general ledger of games in Flynn's Arcade. The room is a copy-in room: every
cabinet here also lives in its home room, and the copies are the deliverable
so this room stands alone (its own ZIP, its own service worker, offline).

## The files

Room shell: `index.html`, `sw.js`, `README.md`, `COLLECTION.md`,
`THIRD-PARTY.md`, `LICENSE`, `LICENSE-CONTENT.md`, and the banner
`assets/davids-arcade-banner.jpg` (AI-generated for this room; its caption on
the page is the house standard).

The headliners, copied from Nerd Heaven: `games/shardstorm.html`,
`games/bughunt.html`.

The shelf, copied from Flynn's Arcade: `games/asteroids.html`,
`games/tron.html`, `games/invaders.html`, `games/defender.html`,
`games/paper-airplane.html`, `games/primordial-soup.html`,
`games/robot-daemon-scroller.html`, `games/pinball.html`,
`games/breakout.html`, `games/tempest.html`, `games/frogger.html`,
`games/ai-karts.html`, `games/solitaire.html`, `games/gin-rummy.html`,
`games/tarot.html`, `games/bulletin-board.html`, `games/crossroads.html`,
`games/infinity-complex.html`, `games/wandering-hub.html`,
`games/gravity-golf.html`, and the scene art `games/assets/arcade-banner.webp`,
`games/assets/complex.webp`, `games/assets/cosmic.webp`,
`games/assets/crossroads-station.webp`, `games/assets/deepsea.webp`,
`games/assets/haunted.webp`, `games/assets/hub-valley.webp`,
`games/assets/western.webp`.

## Adaptations in the copies (the only changes from their home-room bytes)

- Every Flynn cabinet's bottom-left pill, which reads "← Flynn's Arcade" at
  home, reads "← David's Arcade" here. Its target (`../index.html`) already
  resolved to this room's front page unchanged. One pill per file, twenty
  files. All other bytes, including the prose, are the home-room bytes.
- `games/shardstorm.html` and `games/bughunt.html`: navigation targets only.
  The "← Back to Nerd Heaven" link now reads "← Back to David's Arcade" and
  points at `../index.html`; the Everyday Cool hub link goes one level deeper
  (`../../../index.html`); the lesson links and Shardstorm's X-Ray Time
  Machine link point back to Nerd Heaven (`../../nerd-heaven-tech-support/…`),
  where the lessons live. Game code untouched — the flight recorders in both
  games verify against the same code that Nerd Heaven ships.

## The standing rule for a copy-in room

If a cabinet in this room is ever fixed or changed in its home room, the fix
belongs here too — re-copy the file and re-apply the adaptations above, in
the same pass. A stale copy is a bug that moved house (Caeled's Law,
corollary alpha, runs in both directions).

Local changes to imported files: the navigation adaptations listed above,
and nothing else.

## AUTO mode (2026-11-28, later the same day)

Flynn's QA asked his arcade for an autoclicker mode; David seconded it for this room before it was even built. The action cabinets here carry the same fitted AUTO block as Flynn's room (see that project's notes for the full record): `games/shardstorm.html` and `games/bughunt.html` (from Nerd Heaven — the originals there were fitted in the same pass, so the copies stay in step), plus `games/asteroids.html`, `games/invaders.html`, `games/defender.html`, `games/robot-daemon-scroller.html`, `games/pinball.html`, `games/ai-karts.html`, `games/breakout.html`. This is a second sanctioned adaptation for the copies, of the same standing as the pill relabel: if a cabinet's AUTO block is ever changed at home, it is re-fitted here in the same pass. The front page's Help (`index.html`) explains the button. Service worker cache `davids-arcade-v2` in `sw.js`.

## Save Agent pointer (2026-11-28)

The front page's Help (`index.html`) gained a "Saving levels" line pointing at the Save Agent lesson in Nerd Heaven — the little home server that keeps Dash Builder levels (the headliner card's studio) as plain files with play links for the house. No game files changed. Service worker cache `davids-arcade-v3` in `sw.js`.

## Touch controls re-copied (2026-11-29)
`games/bughunt.html` and `games/shardstorm.html` received the identical touch work as their Nerd Heaven originals the same pass (tap-to-fire on pointerdown for Bug Hunt; multi-touch hold-buttons into `liveKeys` for Shardstorm; both canvases pinned with `touch-action: none`) — the pair diff against the originals remains only the arcade's own back-link pills. `sw.js` cache bumped `davids-arcade-v3` → `davids-arcade-v4` so phones pick up the new copies (both games are precached here). Audit record lives in the Nerd Heaven COLLECTION.md.

Pingball (2026-11-29): `games/pingball.html` — David's copy of the Nerd Heaven
original, copied in the same pass under the standing rule (a fix in a cabinet's
home room gets re-copied here). Differs from the home copy only in its links:
back pill to this room's index, lesson links to the Nerd Heaven lesson. New
star card beside Bug Hunt on the index; `sw.js` precache added the game and
the cache bumped to davids-arcade-v5.

Pingball update (2026-11-29): `games/pingball.html` re-copied from Nerd Heaven
in the same pass as the budget-meeting addition (center table: bounces balls
off, draws them in when in session, adjourns them at random). Cache bumped to
davids-arcade-v6.

Pingball update 2 (2026-11-29): `games/pingball.html` re-copied with the
Clippy outlane save (rare, capped at two a game). Cache bumped to
davids-arcade-v7.

Pingball update 3 (2026-11-29): `games/pingball.html` re-copied with the
physics tuning (rolling drag, slower gravity, stronger flippers, tamer
slings, narrower outlane) and the reward economy (banked drain bonus,
combos, skill shot, multiball jackpots, rollback at 12,000). Cache bumped
to davids-arcade-v8.

Pingball update 4 (2026-11-30): `games/pingball.html` re-copied with the
rebuilt Clippy save (one roll per outlane visit; deflection rides up the
channel into play instead of rattling back down it) and the matching
kickback aim fix. Cache bumped to davids-arcade-v9.

Pingball update 5 (2026-11-30): `games/pingball.html` re-copied with the
mouth-exit Clippy/kickback save (the ball is thrown into the flipper zone
instead of up the outlane channel, whose exit PM made the old save a coin
flip). Gate: 12/12 drop-test entries saved. Cache bumped to
davids-arcade-v10.

Pingball update 6 (2026-11-30): `games/pingball.html` re-copied with the
Shift update — a winnable shift (PMs + P-I-N-G + intern objectives,
SLA-met payout, richer next shifts), full-value banked bonuses, synergy
every third hit, and telegraphed sick leave. Cache bumped to
davids-arcade-v11.

Pingball update 7 (2026-11-30): `games/pingball.html` re-copied with the
launch repair — the playfield speed cap no longer eats the plunge (the
lane is exempt), the plunger works on a lane ball in any mode, a parked
lane ball is fed back and relaunched at full power, and AUTO plunges
parked balls only. Cache bumped to davids-arcade-v12.

Pingball update 8 (2026-11-30): `games/pingball.html` re-copied with
expert mode — an EXPERT pill spreading the flippers ten pixels a side
for a wider drain, guides and playfield art moving with the pivots,
choice remembered between visits. Cache bumped to davids-arcade-v13.

Pingball update 9 (2026-12-01): `games/pingball.html` re-copied with
the Exec — a suited walkthrough who crosses the field on his own
schedule and deflects the ball with his stride plus a wayward swat,
help or harm decided by where the ball met him; no score for touching
him. Cache bumped to davids-arcade-v14.

Pingball update 10 (2026-12-01): `games/pingball.html` re-copied with
Clippy v4 — the save bounces up the outlane channel instead of
dribbling out of the mouth, the low roll is now the occasional
outcome, and Clippy works the right outlane too. Cache bumped to
davids-arcade-v15.

Among the Racks (2026-12-01): NEW cabinet `games/among-the-racks.html`
— David's idea from that morning (an Among Us-style game), cast by
Steven off the Pingball table's world and then re-cast onto the plant
floor his riff supplied: Product Manager, Production Manager,
Engineering, Maintenance, the Budget Guy, the Union President, and
the Guy on Line 700, with the player as the Operator. One is secretly
the Faker, who fake-works (his jobs never move the SHIFT bar) and
puts crewmates "on break" when he gets them alone. Meetings are the
game: statements are generated from the round's actual zone log —
every honest statement checks against the receipts, the Faker's
contains exactly one lie, the visiting External Team can be honestly
wrong (false is not the same as lying), and the Guy on Line 700's
statement always carries one extra true observation. The Vendor
drops by and testifies to one real sighting. Audit (real keys and
clicks, file://): player steered to a station and completed a job;
a staged bench fired by the game's own rule; report by walking to
the body; statement verification against the log — innocents 0 false
claims, the Faker exactly 1; voting the Faker out by clicking his
card won the game; voting an innocent out and resuming continued
it; zero exceptions. Card added to `index.html` beside Pingball;
`sw.js` precaches it, cache davids-arcade-v16.

Addendum (2026-12-01, later): the start-of-day choice, at Steven's
word from his own plant mornings — the walk around the plant was
never just a stroll; the best of it (including what to ignore) was
learned over coffee and small talk, and thirty minutes of it never
failed to pay back an hour of searching. Every shift now opens on
the choice: GET RIGHT TO WORK, or TAKE THE STROLL — 45 seconds with
a coffee while the crew drifts to their first stations, small-talk
bubbles overhead, and at the end a notes card: two first-drift
sightings plus the Guy on Line 700's coffee observation, all drawn
true from the round log and carried into the first meeting's
notebook. The Faker cannot bench or sabotage during the stroll; the
cost is the clock and the player's own first jobs. Audited both
ways with real keys and a real click on the stroll card; the core
game regression (bench, report, statement verification, vote) ran
green in the same pass.

Addendum 2 (2026-12-01, midday): slower, and the Record — both at
Steven's word after his first look ("the whole game passes in a
minute or so"). Pacing: station cooldowns now gate the work (a
finished job resets its station for everyone, 20–30s), jobs run
7–10s, crew gains +5 and the Operator +10, first bench waits
40–55s, the found-body window is 40s. And the Record: everything
said and done is kept — the choice, the stroll notes, line-downs,
every statement, every notebook page, every vote — and pressing R
(or the RECORD button) anywhere, floor, stroll, or mid-meeting,
pauses the game door-game style and shows it all, so something
said in round one can be weighed in round three. The meeting
carries a Record button at the top as well as the bottom. Audit:
pacing measured (bar at ~30% after the fastest-fill window, about
half the old speed before meetings stretch it), the Record opened
and closed from the floor and from inside a meeting with the vote
intact on return, statement verification still exact, zero
exceptions.

SiliconLab star card (2026-12-01): a star card beside Among the
Racks links Flynn's processor bench in Nerd Heaven
(`../nerd-heaven-tech-support/processor-architecture-workbench.html`),
at Steven's direction that the link belongs in all three arcades
and the room itself. `index.html` changed; `sw.js` cache
davids-arcade-v17.

Addendum 3 — the 3D look (2026-12-01, David's first note): David
played and said the Among Us he plays is more "3D" — Steven
confirmed the meaning: people standing in a room, not tokens on
a floor plan. Presentation-only pass on
`games/among-the-racks.html`: each zone gained a back-wall band;
the flat floor-bar racks became standing cabinets (top face,
side face, shelves with crates) along the walls; the station
consoles and the emergency desk stand as furniture; and
everything that stands — racks, consoles, desk, benched crew,
visitors, crew, the operator — now draws in ONE pass sorted by
feet-y, so a walker passes behind one rack and in front of the
next. No game rule, number, or receipt changed. Verified:
audit3 end-to-end on the new build (crew win, statement
verification exact, the Record from floor and meeting, zero
exceptions) and a sighted screenshot — cabinets stand, crew
overlap them in correct depth order. (The older v1 audit's
25-second bench poll no longer fits the slowed 40–55 s
first-bench cooldown; it is stale, not a regression — audit3 is
the current full-game audit.) `sw.js` cache davids-arcade-v18.
David's verdict on the new look is the open receipt.

## Addendum — a door home for the VR Room (2026-12-04 evening, Steven's path rule)

`vr-room.html` had no exit at all — twenty-four tables and no way out but the headset button. It now carries an exit door on the south wall behind the spawn ("← The VR Zone", `../vr-zone/index.html`, on the room's own launch-on-click pattern), under Steven's rule that every room carries a door back to the Zone. Service worker `davids-arcade-v20`; the provenance map now tracks `vr-room.html` (40 → 41 files).

## Addendum — the mirrored walk, fixed (2026-12-04 late)

`vr-room.html` carried the same stick-move inversion Steven reported across the walkable rooms (the camera entity Group's +Z points behind the view; the direction is now negated — mechanism and bench proof in the vr-zone COLLECTION.md; this room was one of the two driven in the proof, dot product 1.000 on both axes). Service worker cache bumped `davids-arcade-v20` → `davids-arcade-v21` for the change. Files: `vr-room.html`, `sw.js`, `COLLECTION.md`.

## Addendum — Shardstorm cabinet: Flow keeps its best (2026-12-06)

The Shardstorm cabinet received the same change as its home room the same day (record in the Nerd Heaven COLLECTION.md): Flow mode now keeps a best score on the device, shown on the title and game-over screens. Service worker cache bumped `davids-arcade-v22` → `davids-arcade-v23`. Files: `games/shardstorm.html`, `sw.js`, `COLLECTION.md`.

## Addendum — Shardstorm cabinet: initials (2026-12-06, evening)

The cabinet received the evening's initials change with its home room (record in the Nerd Heaven COLLECTION.md): a new best is signed — typed at the game-over screen — and the signed mark shows on the title and game-over screens. The two flat copies share one board on the same browser. Service worker cache bumped `davids-arcade-v23` → `davids-arcade-v24`. Files: `games/shardstorm.html`, `sw.js`, `COLLECTION.md`.

## Addendum — Shardstorm cabinet: the shot tally (2026-12-07)

The cabinet received the shot tally with its home room (record in the Nerd Heaven COLLECTION.md): shots and hits are counted, the percentage rides with the score on the HUD and the game-over screen, and a best keeps its tally in the stored record beside the score and initials. Service worker cache bumped `davids-arcade-v24` → `davids-arcade-v25`. Files: `games/shardstorm.html`, `sw.js`, `COLLECTION.md`.

## Addendum — Kiss the Pocket cabinet (2026-12-08)

A new visiting cabinet from Nerd Heaven: `games/kiss-the-pocket.html`, Steven's bowling original (designed and built Dec 8; full record in the Nerd Heaven COLLECTION.md). The copy differs from its home-room original only in links — back pill to this room's `index.html`, lesson link to `../../nerd-heaven-tech-support/kiss-the-pocket-lesson.html` — verified by reverse-substitution byte comparison. Its card stands with the headliners on `index.html`. The VR version stays in Nerd Heaven and the VR Zone; no table was added to `vr-room.html` in this pass. Service worker cache bumped `davids-arcade-v25` → `davids-arcade-v26`, the new cabinet in the precache. Files: `games/kiss-the-pocket.html`, `index.html`, `sw.js`, `COLLECTION.md`.

## Addendum — Kiss the Pocket cabinet: amateur mode (2026-12-09)

The cabinet received the amateur mode with its home room (record in the Nerd Heaven COLLECTION.md): the AMATEUR toggle draws the ball's projected path to its first pin before the throw. Copy still differs only in links (reverse-substitution verified). Service worker cache bumped `davids-arcade-v26` → `davids-arcade-v27`. Files: `games/kiss-the-pocket.html`, `sw.js`, `COLLECTION.md`.

## Air Hockey cabinet · 10 December 2026

A flat cabinet for Dad's newest original, visiting from Nerd Heaven (record there): `games/air-hockey.html` — the Nerd Heaven build with its lesson and VR links re-pointed across to the original folder, the same arrangement as Kiss the Pocket's cabinet. Card on `index.html` after Kiss the Pocket's; service worker `davids-arcade-v27` → `davids-arcade-v28` with `games/air-hockey.html` added to the precache. The VR table itself stays in Nerd Heaven for now; a table for it in David's VR Room is Steven's call, as it was with Kiss the Pocket.

## Shardstorm cabinet — time, accounted · 10 December 2026

The cabinet copy of Shardstorm took the same change as the Nerd Heaven original (record there): hits now pay base × 60 ÷ the seconds since the last hit, clamped [×1, ×60], with the run's time, average orient and fastest orient on the game-over screen and the ORIENT readout on the HUD. Bench proof ran on the original; this copy is byte-identical in the game's script apart from the cabinet's own links. Service worker `davids-arcade-v28` → `davids-arcade-v29`. Files: `games/shardstorm.html`, `sw.js`, `COLLECTION.md`.

## The Vector Shelf visits — Tailgunner, Star Trek, Red Baron · 13 December 2026

Three flat cabinets visiting from Nerd Heaven, Dad's vector tributes built the same night at Steven's pick from Bitvint's "Beyond the Classics" list: `games/tailgunner.html` (the dive — stop them far away, far kills pay most), `games/star-trek.html` (sector command: phasers drink energy, torpedoes are counted, dock gently at the starbase), and `games/red-baron.html` (the sight never moves; fly the aeroplane, mind the ground). The cabinets are the Nerd Heaven files with link deltas only (lesson links point back to Nerd Heaven, the back link points to this arcade's home, the shelf link climbs one more level). Cards on this arcade's `index.html` after Air Hockey's. The builds were audited through the human input path in Nerd Heaven before shelving (record there); the boys' receipts are open. Service worker `davids-arcade-v29` → `davids-arcade-v30`. Files: `games/tailgunner.html`, `games/star-trek.html`, `games/red-baron.html`, `index.html`, `sw.js`, `COLLECTION.md`.

## The Road and the Fly visit — Pole Position & Yars' Revenge · 13 December 2026

Two more flat cabinets visiting from Nerd Heaven, built the same night at Steven's addendum to the Vector Shelf picks: `games/pole-position.html` (the road: hold the throttle, mind the curves, beat the clock) and `games/yars-revenge.html` (the fly: nibble the wall, charge the cannon, shoot the Qotile, and dive out of your own shot's way; the rainbow band is the safe place). Link deltas only, as with the Vector Shelf cabinets; cards on this arcade's `index.html` after Red Baron's. Audited through the human input path in Nerd Heaven before shelving (record there, including the bench's two lost test pilots under the friendly-fire rule). The boys' receipts are open. Service worker `davids-arcade-v30` → `davids-arcade-v31`. Files: `games/pole-position.html`, `games/yars-revenge.html`, `index.html`, `sw.js`, `COLLECTION.md`.

## The Vector Shelf completes its visit — Star Castle & Rip Off · 13 December 2026

Two more flat cabinets visiting from Nerd Heaven, the last of the Bitvint five: `games/star-castle.html` (mine the three turning rings, line up the gaps, kill the cannon) and `games/rip-off.html` (guard the eight fuel canisters; pirates tow them off, a shot pirate drops its can where it fell). Link deltas only, as with the earlier Vector Shelf cabinets; cards on this arcade's `index.html` after Yars' Revenge's. Audited through the human input path in Nerd Heaven before shelving (record there, including the shot-tunnelling fix both games needed). The boys' receipts are open. Service worker `davids-arcade-v31` → `davids-arcade-v32`. Files: `games/star-castle.html`, `games/rip-off.html`, `index.html`, `sw.js`, `COLLECTION.md`.

## 2026-12-13 (evening) — four more flat cabinets: Battlezone, Space Wars, Omega Race, Gravitar
Flat cabinet copies of the evening's Vector Shelf additions in `games/` (lesson links point back to Nerd Heaven, footer to David's index, shelf link to the collection arcade), four card-star entries in `index.html` after Yars' Revenge's, and the service worker bumped to `davids-arcade-v33`.

## 2026-12-13 (night) — three more flat cabinets: Black Widow, Space Duel, Quantum
Flat cabinet copies of the night's Vector Shelf completions in `games/` (lesson links point back to Nerd Heaven, footer to David's index, shelf link to the collection arcade), three card-star entries in `index.html` after Gravitar's, and the service worker bumped to `davids-arcade-v34`.

## 2026-12-26 — Gravitar touch fix re-copied
Steven's field report from his iPhone: Gravitar's touch screen did not work — the cabinet's only touch handler fired the gun, while turning and thrust lived on the keyboard alone. The home-room fix in Nerd Heaven (hold-button touch pad feeding the same loop the keys feed, multi-touch; tap on the sky aims before firing) is re-copied here in the same pass under the standing rule: `games/gravitar.html` carries it with this room's link deltas unchanged. Touch audit on the lone file (CDP touch events, phone viewport): 13/13 PASS, zero exceptions. Service worker bumped to `davids-arcade-v35`. Files: `games/gravitar.html`, `sw.js`, `COLLECTION.md`.
