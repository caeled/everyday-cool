# The Cathedral — collection record

Built 2026-12-05 at Steven's order. He asked whether a room walled in stained glass
could play just the audio of a church's Facebook stream; the honest answer shaped the
build: Facebook audio cannot be extracted (their player, their segments, CORS), so a
Facebook stream plays in Facebook's own corner player inside the room, while a direct
audio stream gets the full treatment — sound in the dome, with a stone-room echo when
the stream's CORS allows the Web Audio graph, plain playback when it does not, and
never silence for the sake of the effect. Steven's orders on top: a flat entry form
("copy paste then entry into room"), the name **Cathedral**, Methodist iconography,
and the glass carrying King James words.

**The glass became St. Paul's own.** Mid-build Steven handed over the church's
iconography record — a document describing all twelve of St. Paul's glass works — and
the room was rebuilt around it: the nine sanctuary windows in their own order around
the round nave, the Resurrection Morning as the great window (rose at its apex, the
angel on the stone, the three Marys, cypress against the tree of life), Moses and the
Law and the Ascension Stairs suite flanking the door, and the Heritage & Covenant
entrance shields drawn on the door itself. Dedications from the record ride in the
windows' name scrolls where the record gives them plainly. The dome keeps the cross
and flame at its crown, per Steven's Methodist call; two windows carry their KJV lines
("He is not here: for he is risen." — the Resurrection Morning; "Behold, I stand at
the door, and knock." — the Light of the World; "I am the good shepherd." — the Good
Shepherd).

**The services list is Steven's design.** He asked first for a lookup that would scan
for the last four services; the Facebook connector cannot read the Page (403,
PROFILE_NOT_ACCESSIBLE), and he supplied the better mechanism himself: a file he can
drop. `services.txt` (seeded with his beta list — five links, four services; two links
pointed at the same Nov 29 service, one kept) feeds the dropdown; the form also takes
a dropped file, kept in the browser. Exact dates for three of the four sit behind
Facebook's login wall, so their labels are plain, and the file says so.

**Defects the bench caught, in the order it caught them:** (1) two script blocks lost
their opening tags in chunked writes — found by counting tags, not by the page, which
would have shown the code as text; (2) elements' meshes form a beat after the elements
— every material assignment now waits through `whenMesh`, the Map Room's poll lesson
applied from the start; (3) the dome's replacement material dropped the markup's
BackSide and the dome rendered nothing — proven by painting it red; (4) the wall
panels' rotation formula (`ang + 180`) faced the great window away from the room and
the side windows askew — the correct form is `rotation.y = -ang`, and the audit now
asserts every panel's facing (all read 1.000). The audit (headless local mirror,
exception capture on) drives the human paths: console PLAY from the stance by raycast,
a delegated click, Space aimed at the SCREEN button, the stick walk along the look
(1.000), a direct-audio service playing and pausing with the echo wired, and Steven's
own St. Paul's link arriving as the Facebook player. All green.

Files: `index.html` (the entry form), `cathedral.html` (the room), `services.txt`
(the services list), `README.md`, `COLLECTION.md`, `LICENSE`, `LICENSE-CONTENT.md`.

Open receipt: Steven entering with his church's real stream — tomorrow's service,
live or an older one — in the headset or on the desktop. The bench has proven
everything a bench can; the room is his to sit in.

## Addendum — the touch pad's other two cathedrals (2026-12-05, later)

Steven's deeper idea, given as the room was finishing: "can you have a small touch pad
that allows you to strip away layers causes the walks the building to slowly dissolve
instead of a building you are sitting in a redwood forest with the glass scattered
between the trees… one that just turns the dome into the night sky. Can be simple abc
on keyboard and the buttons on a quest controller… Default should be the church… But
both options are cathedrals in and of themselves."

Built as ordered. The console is the touch pad; its third row is **A · CHURCH /
B · FOREST / C · NIGHT** (the same letters on a keyboard; on a Quest, the lower face
button is the Forest, the upper is the Night, the thumbstick click comes home).
**The Forest:** the walls, dome, cornice, pews and floor fade over ~4.5 seconds while
110+ redwoods fade in around a clearing — trunks out to 58 m in exponential fog for
depth, one old sequoia (trunk 4.6 m at the base, 58 m tall) north of the clearing and
one of its stumps at the clearing's edge, light shafts through the canopy, fallen logs
for benches. The eleven windows fly out and stand between the trees; the screen lifts
off its stand, grows, and floats above the clearing; and with a direct (CORS-granting)
stream the sound's position rises into the canopy — Steven's own note: that is where
the speakers are in the real church anyway. **The Night:** the dome's material swaps
its glass for a seeded night sky (Milky Way, 1,500 stars, a moon) and the room's light
dims; the glass stays lit on the walls. The Church is the default state and one press
away from either. The dissolve is a state lerp, so every path (church→forest,
forest→night, night→church) runs through the same machinery.

Also at his order the same hour: the Dream Room gained a glass door to the Cathedral
on its north wall, and the entry form now says plainly that the room opens flat in a
browser — WASD, Space, A/B/C — so the change of rooms can be tested before a headset.

## Postscript — the bench verdict and the last three additions (2026-12-05)

The full bench audit (scenarios A–D) is green: the Forest resolves at forestT 0.98 with
117 trunks standing, the great window's panel 9.2 m from its wall pose among the trees,
the screen floating at the clearing, fog at 0.029; the C key brings the Night and the A
key comes home, zero page exceptions throughout. One check — the door's texture — read
false in that run and landed at 8.0 s on a targeted recheck: a mesh-timing race under
load, the known class, not a defect in the door.

Three additions followed at Steven's word the same afternoon. The services list is
**editable in place** on the entry form (an "Edit the list right here" button opens the
list as text; saving keeps his copy in his browser — verified on the bench: 5 options,
edit, 6, forget, 5). The list itself grew twice: **nine services from Steven's own
archive** at caeled.geekgalaxy.com/web/stpauls (MP4s he saved before Facebook deleted
them — direct files, verified video/mp4 with range support; his server sends no CORS
header, so they play in the corner window until it does), and **three "From Rome"
recordings** — Pope Leo XIV's Dec 2 general audience, Pray with the Pope for December,
and the Nov 29 homily — direct MP3s from the Vatican's media server, found through
Cathivo's index (cathivo.com/catholic-news/audio). And the touch pad gained its fourth
letter: **V — the Sistine Chapel**, a door to the Vatican's own virtual tour
(vatican.va/various/cappelle/sistina_vr) rather than a dissolve, at Steven's word:
"Our touch pad disolves needs a V." Verified on the bench: pressing V issues the
request to the Vatican's tour, zero exceptions. The Cathedral is also the Dream Room's
third door (north wall, beside the table) and the VR Zone's thirteenth.

## Addendum — the Forest, made real; and the poster (2026-12-05, evening)

Steven's verdict on the first Forest: the building is fine, "but can the forest look
real." It could not, procedurally — so the Forest is now a **photograph**: a 360°
equirectangular shot inside the Navarro River Redwoods (Bob Dass, CC BY 2.0, via
Wikimedia Commons; `forest-pano.jpg`, credited in `THIRD-PARTY.md`), wrapped at r 70
with its horizon at eye level. The room's own ground disc covers the photo's lowest
band, so the turnout the photographer stood in never shows; the built grove was thinned
from 110 trunks to 18 dark foreground silhouettes (20–34 m out) for parallax, the built
canopy and the giant sequoia were removed — the photograph's own canopy and giants
carry it now. A hilltop-vista panorama (Hiouchi) was downloaded, viewed, and rejected:
you would have sat above the forest, not in it. Bench: forest state 0.98–0.99, zero
exceptions, screenshot-verified across three passes. (The scenario-D grove census in
the bench audit counted built trunks; the photograph carries the grove now.)

The same evening, at Steven's word, his **Sermon** — written in the chat the hour the
room shipped, corrected by him at 16:46 — stands as a poster above the entry form,
verbatim: "That, Dear Catholic Church (original 'all' meaning) is how you bring the
youth back into Church… Go to them."

**The double pull (Dec 5, 2026, evening — Steven's headset found it):** in the Quest, one trigger pull reaches the room by two event paths at once — the hand's 'triggerdown' and the laser cursor's 'click' — and every console button is a toggle, so each pull pressed PLAY twice and nothing ever played; the dissolves worked because they also ride the polled face buttons, a single path. The bench audits had dispatched only one event per press, so they never saw it. The two halves do not even arrive together: 'triggerdown' fires at the press and the cursor's 'click' at the RELEASE — Steven's field report an hour later ('The Pope message plays but you have to hold the button down') caught exactly that: a quick tap toggled twice too fast to hear, a hold played until the release toggled it off. The cure: activation counts a pull by gesture, not by clock — a click that follows a triggerdown on the same panel is swallowed as that pull's release half however long the hold, the reverse order and same-path repeats are swallowed inside 400 ms, and a bare trigger pull that hits no panel starts or pauses the service (the Zaxxon house rule). Proven by a dedicated audit delivering the real sequence (dedupe-audit.py: press, hold, release — plays and stays playing; second pull pauses and stays; both-orders pairing; the bare pull simultaneous with a panel press is swallowed, alone it toggles; zero exceptions). The screen notes now also tell the headset truth: Facebook's and YouTube's corner players cannot be shown inside a headset at all — those services are flat-screen only; the archive services play their sound in the room via the console, and the Rome audio plays outright.

**The N door (Dec 5, 2026, evening — Steven's ask):** yes, a 360° scan of Notre-Dame exists — Columbia University's Media Center for Art History photographed her in 360° under the Mapping Gothic project (2008–2011, Stephen Murray and Andrew Tallon), so the tour shows the cathedral as she stood before the fire. The console's bottom row is now two doors: V · THE SISTINE CHAPEL and N · NOTRE DAME, the N navigating to https://mcid.mcah.columbia.edu/media/panos/pano-tours/Paris-Notre-Dame/ (verified live, HTTP 200; the bench audit captured the navigation request itself — the sandbox browser cannot reach the public internet to load it). Keyboard N works too; both doors are credited in THIRD-PARTY.md. Steven also asked after New York's cathedral: St. Patrick's, whose interior is walkable in Google Street View, but it has no stable public tour page to hang a door on, so no door was wired for it.

**The P door (Dec 5, 2026, evening — Steven: "The street view would be fine if you can integrate it. I've walked it before"):** the console's bottom row is now three doors — V · SISTINE CHAPEL, N · NOTRE DAME, P · ST. PATRICK'S. The P navigates to Google Street View's indoor tour of St. Patrick's Cathedral, New York, at the nave panorama itself (pano CIHM0ogKEICAgIDEg5Sa4AE): the link was walked in Google Maps before wiring and opens in the nave looking west toward the rose window — no street, no searching. Bench-verified (pdoor-audit.py: 11 buttons, the press issues the navigation to that exact URL, zero exceptions).

**The S door (Dec 5, 2026, evening — Steven: "Pick your church kids"):** Muse's pick, at Steven's invitation: the Sagrada Família, Barcelona — Gaudí's church built as a forest, the columns branching like trees, which is also what this room's Forest mode does. The console's bottom row is now four doors (V · SISTINE, N · NOTRE DAME, P · ST. PATRICK'S, S · SAGRADA); the S navigates to Google Street View at a nave panorama of the basilica (pano XDtIb1mTfJoIX6NYm27fUA), walked and verified in Google Maps before wiring — it opens among the branching columns with the glass light on the floor. Bench-verified (sdoor-audit.py: 12 buttons, the press issues the navigation, zero exceptions). Steven's verdict on the pick: "That is the perfect addition."

**The November services (Dec 6, 2026, ~2:20 AM — Steven's rescue, Muse's hands):** Facebook kept deleting the church's service videos before Steven could save them, so Muse pulled all four November services down itself (yt-dlp, direct watch links; the share links died from the bench) and held verified copies until they reached his archive: Nov 8, Nov 15 (25th Sunday after Pentecost), Nov 22 (Christ the King) and Nov 29 — the last already on his server by his own download. Delivery ran through a GitHub release on a repo in his account after Muse's own storage refused the size (HTTP 413); the repo was made public long enough for him to download without a sign-in fight, the three files landed in his StPauls folder beside Nov 29 (his screenshot, 02:19), and at his word the release was deleted the same night — verified 404, his server copies untouched. All four were then verified live on his archive (200, video/mp4) and added at the top of `services.txt` in this same pass, ahead of the 7:48 AM dawn post that points the parish here.

**The live relay (Dec 6, 2026, ~2:30 AM — Steven's design):** his idea, stated plainly: "couldn't you start a small relay server, spawn a browser and just redirect the sound to the room from a live stream link." Built as `Start-LiveRelay.ps1` (delivered to his files, kept beside his downloader in the StPauls folder): he pastes the week's live-stream link, yt-dlp resolves the audio stream, ffmpeg republishes it as a small HLS stream into a `live` subfolder his IIS already serves over HTTPS, and the script writes that folder's `web.config` itself (the .m3u8/.ts MIME types, and the CORS header the room needs to carry the sound). No browser needs spawning — the resolver reaches the same audio the browser would play. The room's side: `cathedral.html` gained an HLS branch in setupMedia (native HLS where the browser has it, hls.js from CDN elsewhere; credited in THIRD-PARTY.md), and `services.txt` carries the standing line "LIVE - Sunday Service (live relay)" at the top. Bench-proven Dec 6: the full chain against a real Facebook service video (resolve → audio pull → HLS playlist and segments), and the hls.js branch played a live playlist in the bench browser with its clock advancing. The first real live stream is the field test, and it is Steven's. Later the same night, at his word ("can that be added to our public package? with a small directions pop up? if someone wants and are on a computer at least that might work"), the relay went public: the script — generalized, his own server's address replaced by the pattern anyone can follow — is shelved in this project as `Start-LiveRelay.ps1`, so it rides the room ZIP and the VR pack alike, and the entry page gained a small directions pop-up ("Carry a live service into the room — the relay") that explains the whole thing plainly and offers the script as a download. His reasoning is the shareware reasoning the whole collection runs on: someone else, on a computer, might carry their own service in too.
- Dec 6, 2026 (morning): playback controls joined the console's empty lower half, at Steven's ask — skip buttons (−5 MIN, −30 SEC, +30 SEC, +5 MIN) and a progress bar drawn as one rail in ten touches: press along it to jump to that tenth of the service. The playhead and a current/total time readout redraw every second while something plays; the seek controls sit dimmed until a seekable service or story is loaded, and a live relay honestly reads LIVE — a live service cannot be rewound. Seeks run through the same press path and gesture guard as every other console button, so one trigger pull is one jump.

## 2026-12-14 — the fourth room: the Circuit Rose
Steven brought an image — a rose window whose tracery is gold circuitry, red and blue glass around a golden spiral, a picture he understands was produced by two AIs talking to each other — and named what it meant: "Its what that cathedral is anyway — a fusion of the technology and images." The pad's rooms were three (Church, Forest, Night); the pad now has a fourth, and it works the dissolve engine in the opposite direction from the Forest: instead of the glass scattering, it GATHERS.
- `circuit-rose.png`: Steven's image, carried in whole (his crop, 462×453), set as the window itself and thrown again as the light pool on the floor.
- `cathedral.html`: the `rose` mode end to end — a fourth TARGETS state (church 0, forest 0, rose 1, amb 0.5, pt 0.3) with its own interpolation rate; a third pose per window in `panelPoses` (a ring of radius 3.8 m around the window's centre at (0, 5.4, −8.6), each panel rolled radially like a petal and scaled to 0.52, the great Resurrection Morning panel at the crown, a 0.07 m z-stagger so neighbours layer instead of z-fighting); the pose application is now a three-way blend (home/forest/rose) with scale; the screen sinks below the floor in the Rose (the service becomes sound only, panned to the window — there is nothing to watch; the glass is what there is to see). `buildRose()` builds the room that forms around the standing place: its own stone floor (dark slabs with gold traces etched into the texture), the north wall, the window disc with its glow and two gold binding rings, circuit-drawn lancets flanking it, a two-step platform, pointed-arch arcades down both sides with dark recesses behind the openings, two candle stands with lit flames and one warm point light, two light shafts, the window's light pooled on the floor (the same image, additive, stretched), and three gold traces with via pads running out of the pool toward the standing place. The console's mode row is re-laid for four rooms (A · CHURCH, B · FOREST, C · NIGHT, R · ROSE); the pad press, the R key, and the Quest grip squeeze (button 1, polled with the other face buttons) all open it; the console status line names it; the in-room help and the entry page (`index.html`) describe it in Steven's own framing.
- Found and fixed on the way, by the audit: the panel home poses were captured at engine boot, when the panels' position attributes can still read as the origin — the captured homes were {0,0,0}, which would have sent every window to the floor's centre on the way home from ANY mode (the Forest's return rides the same capture). The capture now polls until the positions are live (the house's own boot idiom, as for the console buttons), and `buildRose()` waits for the poses before forming. The first audit also caught two of its own faults (a texture probe that threw on canvas-textured materials, and a return check that read the panel before the forest weight had finished draining) — the room was right in both cases; the audit was corrected, not the room.
- Audit (`cathedral-rose-audit.py`, localhost-served copy with local A-Frame, zero page exceptions): rose/church/forest weights arrive and leave exactly; panel 0 crowns the rose at (0, 9.2, −8.6) at scale 0.52; panel 3 sits at its computed ring place (3.7613, 4.8592, −8.6) rolled −98.18°; the window texture loads whole (462 px); the rose room shows and folds away; and both round trips — Rose→Church and Forest→Church — land panel 0 at exactly (0, 3.15, −10.55). A screenshot at full rose was read by eye: the circuit window at the centre of the gathered glass, its light on the floor, traces running to the standing place. Steven's headset run is the standing receipt, as with every room here.
