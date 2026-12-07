# The VR Zone — collection record

Catalog project 45. Opened 2026-12-04 at Steven Powell's direction: the day's VR work
(the School, the planetarium, the Java lab, and the four Nerd Heaven volumes) had become
a package in search of a front door, so Steven ordered an entrance room of its own —
"a VR Zone" for every item in the pack, with an exit into the full School VR Hall and
a door in the Hall stepping back. He also asked for a personal element: an avatar of
Muse in the room, telling visitors about it. The greeter by the entrance is that
element — drawn on its panel canvas, signed, and careful to keep the ledger's voice:
what shipped, what the audit proved, what is still owed a receipt.

## Files

- `index.html` — the room. An A-Frame hall (26 × 20 m) in the VR School's movement
  pattern (left thumbstick, floor teleport, point-and-trigger doors; WASD + mouse on a
  monitor). Ten door portals stand along the side walls, each with a canvas label in
  its game's colour: `light-cycles-vr.html`, `shardstorm-vr.html`, `pingball-vr.html`,
  `zaxxon-vr.html` (Nerd Heaven), `magnetic-chamber-vr.html` (Everyday Physics),
  `vr.html` (Tonight's Sky), `physics-hall-vr.html` (Everyday Physics, beta),
  `voxel-builder-vr.html` (Nerd Heaven), `vr.html` (Java Young Robot Builders),
  `vr-room.html` (David's Arcade). The gold double door in the north wall exits to
  `../../school.html`. The audit (headless, local A-Frame mirror) verified all eleven
  launch targets in the scene, all launch planes tagged, all twelve label textures
  drawn, and photographed the spawn view: the gold aisle running to the School door,
  the greeter waving at the right of the entrance. A disclosed seam, `__zone.doors()`,
  lists the doors. What a headset makes of the room is Steven's receipt to give.
- `about.html` — the flat page: Steven's framing of the pack in his own words, the
  door list with flat-playable links, the shareware note (the pack's REGISTER text,
  printed once here as the DOS packs print theirs on their lesson pages), and the
  download button.
- `everyday-cool-vr-pack.zip` — the pack itself, downloadable from `about.html`:
  the Zone, all ten doors with their support files, the School hall, a README,
  REGISTER (Steven's shareware note, adapted from his DOS packs' approved text —
  the A-Frame line in place of the DOSBox line, "the rooms are the part we make"
  in place of the packs line), and the collection's `LICENSE` and
  `LICENSE-CONTENT.md`. Built 2026-12-04; rebuilt whenever the Zone's doors change.
- `README.md`, `LICENSE`, `LICENSE-CONTENT.md` — house copies.

## Wiring beyond the room

- Root `school.html` gained a desk beside the Go Thataway desk at the door
  (position 2.45, 0, 0.6, violet screen): "The VR Zone", `data-url` to this room's
  `index.html` — the Hall's side of the two-way door Steven ordered.
- Everyday Physics took two shelves in the same pass: Grok's beta Physics Game Hall
  (PR #21: `physics-hall-vr.html` + `physics-hall-vr/hall.js`) and the Tesla Chamber
  VR (`magnetic-chamber-vr.html`, delivered by Steven and shelved byte-identical),
  both carded on the room's front page and recorded in its COLLECTION.md.

## Addendum — the path, and the Dream Room (2026-12-04 evening, Steven's orders)

Steven's topology rule, stated twice in ten minutes: every VR room carries a door back to the VR Zone, the Zone carries the one back to the School — "make it a path to explore." The Zone gained its eleventh door: **the Dream Room** (`dream-room.html`, this project), a quiet side room holding one table, and on it the first exhibit — a picture of the On-Call Console as it stood the night it first answered a real ping, plaque and all. Steven's words for the room's origin (2026-12-04 17:22): "Maybe put a dream room in our VR entry for the games, with one table in it. This or images of the console." The room's east wall is deliberately bare: the planetarium theatre Grok is building takes a side door there when it is done, pushed, and merged — Steven's standing order, watched for by a scheduled check. The return-door wiring in the ten destination rooms is recorded in each host project's COLLECTION.md. Seam: `__zone.doors()` lists 12 targets; `__dream.doors()` / `__dream.exhibits()` on the dream room. Headless audit (local mirror): Zone 12 doors + 13 launch elements, dream room door + exhibit registered, no exceptions. Files: `index.html` (dream door, help text), `about.html` (dream card, the Path section, counts), `dream-room.html` (new), `COLLECTION.md`.

## Addendum — the side door (2026-12-04 night, Steven's order)

The Planetarium Theatre landed (Grok's PR #23) and, per Steven's standing order, the Dream Room's bare east wall now carries its side door: a brass-framed door labelled THE PLANETARIUM THEATRE (`../tonights-sky/theatre.html`). `__dream.doors()` lists both doors. The VR pack was regenerated with the theatre inside (see the pack note in this project's README/about): 30 → 61 files, the growth being the theatre's telescope imagery and survey sky. The scheduled watch that waited for the merge was retired once this wiring shipped by hand at Steven's word.

## Addendum — the session server (2026-12-04 night, Steven's order)

Steven, 20:02: "Build what is needed. Put a download terminal for the server app and directions how it might be used into the dream room." The idea, in his framing an hour earlier: the planetarium's sky is "essentially just a moving game state" — so the sharing follows the Save Agent's pattern, not a streaming server. One headset presents; the others follow; each dome renders its own sky from the shared state (place, clock epoch + rate, layers, survey, spotlight, and the show's selection/state/speed), extrapolating between polls and resyncing on each one. Each person still looks where they like — only the console state is shared.

- `session-server.py` — the server: stdlib-only Python 3 on the Save Agent pattern (port 8920, binds the LAN). Serves the folder tree it sits in (it finds its web root by walking up to the folder holding `projects/tonights-sky/theatre.html`, so the same file works in this repo and inside the downloaded pack), keeps one named state per session at `GET`/`POST /state/<name>` with a per-name sequence counter, persisted beside the script under `.session-states/`, and answers `/health`. Its landing page carries the directions. The docstring carries the plain safety note: no password, a LAN you trust only, never port-forward it.
- `session-server.zip` — the download terminal's package: `session-server.py` alone.
- `dream-room.html` — the west wall now holds the download terminal (green monospace screen; its screen is a launch element to `session-server.zip`) and beside it the directions plaque, "HOW IT MIGHT BE USED": download and unzip into the pack folder, run `python session-server.py`, open its address on each headset, then in the theatre's SHOWS tab one person presses PRESENT and the rest FOLLOW. The seam grew: `__dream.downloads()` lists the terminal's download. The theatre's side of the wiring is recorded in the tonights-sky COLLECTION.md.

Audits (2026-12-04 night, headless, local mirror): a two-client run against the real server — the follower converged on the presenter's place (Giza, by latitude/longitude) and clock rate, its clock advanced in step, and when the presenter played a show the follower's own player mirrored it (same show, playing, same speed); no exceptions on either client. The dream room's mirror audit lists both doors, the downloads seam, and 3 launch elements. That audit also caught a defect in this pass before it shipped: the new directions plaque reused the exhibit plaque's variable name, which silenced the room's whole script — renamed, re-audited green. In the pack, `session-server.py` ships in place at `projects/vr-zone/` and `session-server.zip` rides along too — the dream room builds its links in script, where the pack's link rule cannot reach, so the zip travels with the room and the terminal works inside the pack exactly as it does on the site. Files: `session-server.py` (new), `session-server.zip` (new), `dream-room.html`, `everyday-cool-vr-pack.zip` (regenerated), `COLLECTION.md`.

## Addendum — the mirrored walk, fixed (2026-12-04 late, Steven's field report)

Steven, walking the rooms in a headset: "forward takes you back, back on the stick takes you forward. Left seems to move you right." The bench found the mechanism and proved it in the Zone's own code: every walkable room built on the VR School's stick-move template asks the camera ENTITY for its facing — `cam.getObject3D('camera') || cam.object3D` — but in this A-Frame build the camera lookup comes back empty, the fallback is the entity's Group, and a Group's `getWorldDirection` points +Z: behind the view. The template's own comment claimed the opposite, which is how the inversion survived in nine rooms. The two games that always felt right (Light Cycles VR, Shardstorm VR) are the ones that negated the vector. Fix, identical everywhere: negate the direction after `getWorldDirection`. In this project: `index.html` and `dream-room.html`. The same fix landed in `school.html` (the template's source, root — no provenance map), David's VR room, the Java lab, Tonight's Sky VR, the theatre, the Physics Hall, and the Voxel workshop — each recorded in its own project's COLLECTION.md. Proof: the patched Zone and David's room were driven headlessly through their own stick-move component — a forward push moved the rig exactly along the camera's look direction and a right push exactly along its right (dot product 1.000 both, both rooms). Steven's headset is the final receipt. Files: `index.html`, `dream-room.html`, `everyday-cool-vr-pack.zip` (regenerated), `COLLECTION.md`.

## Addendum — the twelfth door: the Map Room VR (2026-12-05)

Steven's idea, ordered the same morning (see the map-room project's own record for the room and its audit). The Zone's south wall gained a second door beside the Dream Room: THE MAP ROOM VR, green, hook "Stand ON the map — and land in it", at (4.5, 7.7) facing the room; `__zone.doors()` now returns thirteen targets (twelve doors + the School exit). The help text and `about.html` counts went eleven doors -> twelve, and `about.html` gained the Map Room card (step in / the flat room). The pack gained `projects/map-room/map-vr.html`, so the door resolves inside the pack as well as on the site. Files: `index.html`, `about.html`, `everyday-cool-vr-pack.zip` (regenerated), `COLLECTION.md`.

## Addendum — the thirteenth door: the Cathedral (2026-12-05)

At Steven's order the Zone gained a thirteenth door: THE CATHEDRAL, on the north wall west of the gold exit (glass-white and gold, `CATH` in `index.html`), leading to the Cathedral's entry form (`../cathedral/index.html`) — the form is that room's front door, since the stream link is pasted there before entering. `__zone.doors()` now returns 14 targets; the help text and `about.html` counts went twelve → thirteen doors, and `about.html` gained the Cathedral card. The Cathedral's own door returns to the Zone, per the path rule. Its full record lives in `projects/cathedral/COLLECTION.md`. Files: `index.html`, `about.html`, `COLLECTION.md`.

## Addendum — the Dream Room's glass door (2026-12-05)

At Steven's order ("put cathedral in the dream room"), `dream-room.html` gained a third door: the Cathedral, gold-framed with a stained-glass label, on the north wall beside the table — the Planetarium Theatre keeps the east wall, the Zone door the south. It leads to the Cathedral's entry form, and `__dream.doors()` now returns three doors. Files: `dream-room.html`, `COLLECTION.md`.

## The fifteenth target: Fantastic Voyage VR (2026-12-06)

At Steven's word ("add body to VR zone"), the Zone gained a door on the north wall east of the gold exit: FANTASTIC VOYAGE VR, pink #ff8fa3, to `../everyday-body/fantastic-voyage-vr.html` — Everyday Body's first VR room, Antigravity's build, shelved in its own project the same pass. `__zone.doors()` now returns 15 targets; the about page counts fourteen doors and carries its card. The room itself carries the return link, per the path rule.

## The sixteenth target: the VR Radio Room (2026-12-07)

At Steven's word, the Zone gained a door on the south wall, centre, between the Dream Room and the Map Room: THE RADIO ROOM, to `../radio-room/radio-vr.html` — the Radio Room's own VR room (desks for its benches, the backyard radio telescope poster, the WA6ZMV plate, and the relay listening desk). `__zone.doors()` now returns 16 targets; the 'Fourteen doors' wording became 'Fifteen doors' (the count names the wall doors besides the gold exit, as before). The room itself carries the gold return panel, per the path rule.
