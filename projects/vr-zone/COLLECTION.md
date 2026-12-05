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
