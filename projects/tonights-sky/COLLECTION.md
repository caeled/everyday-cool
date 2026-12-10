# Collection origin

Original Everyday Cool workshop, proposed for the collection on 14 November 2026 at Steven Powell's request ("I want to add an astronomy Cool to that git. You can use our 'tonight's sky' maybe a mouse movable night sky and other such coollnesses"). Built by Grok Bot (AI assistant) and proposed by pull request for Steven's review; it is not a copy of an upstream project, and this folder is the maintained original.

Reused work: the astronomy math is a JavaScript port of Steven's Skywatch (`programs/sky.py` in https://github.com/caeled/bordeom , commit 3891b439a16b8879e65ac4bb997486cf8722d562, "Add sky.py (Skywatch)"). Ported: Schlyter orbital elements, Moon perturbations, the Jupiter/Saturn great inequality, precession, planet magnitudes, compass and twilight words, the red night-vision idea, a selection of the deep-sky list, and self-test cases. The port adds heliocentric perturbations (also Uranus), Moon parallax, matrix-based star rendering, and rise/set scanning. sky.py itself is not copied into this folder.

Added at Steven's request during the same session: SpaceX satellite tracking (Starlink and Dragon) with the ISS, and a radio astronomy section.

Author-supplied file: `downloads/backyard-radio-telescope-plan.pdf`, supplied by Steven Powell on 14 November 2026 and shipped byte-for-byte unchanged (SHA-256 in `../../provenance/tonights-sky.json`). It is a 4-page staged plan (Stage 0 inventory; Stage 1 hydrogen-line first light with a 1420 MHz feed, SAWbird+ H1 LNA, RTL-SDR Blog V4, ezRA/VIRGO/SDR++; Stage 2 baselines and logging; Stage 3 OnStep/stepper tracking with hamlib rotctld; Stage 4 stretch goals; safety; budget about $200–$420). Plan prepared November 4, 2026, with Muse. The dish, the mount, and the idea are the family's. The workshop links a related Facebook post, "See the dish coming down": https://www.facebook.com/photo?fbid=10244026378851229&set=a.1174251832908 (external; may require a Facebook login).

Third-party data and code are listed in `THIRD-PARTY.md`. The page sends nothing and stores nothing; the only network request is the optional "Refresh orbits" button (CelesTrak).

Banner added November 15, 2026: tonights-sky-banner.jpg (AI/robots theme), part of the collection-wide banner pass.

Link added November 16, 2026: the satellite explainer points to the sister room Satellite Watch (general satellite tracking), which reuses this room's satpass.js, astro.js and satellite.js and links back here and to the radio telescope plan.

Documentation update (20 November 2026): at Steven Powell's direction, `index.html` gained a professional Documentation & source panel with the room README, GitHub source, sources and limitations, workshop download, collection documentation index, and curator profile link. Changed files: `index.html`, `COLLECTION.md`. The addition is documentation and navigation only; no lesson content or workshop behaviour was changed.

Guest exhibit added 23 November 2026: `starfield-atlas.html`, built by Google Antigravity (Gemini) at Steven Powell's direction and shipped byte-for-byte unchanged (SHA-256 in `../../provenance/tonights-sky.json`), with `starfield-atlas-lesson.html`, its back-door lesson and audit by Muse. The audit recovered every catalog star's RA/Dec from the page's own 3D coordinates exactly, found 51 of 59 distances within 4% of the published values, and drove the controls headlessly — picking returned the correct star for all 59 catalog stars. Named bends, printed in the lesson: the Crab Pulsar and Cygnus X-1 are drawn rescaled to ~2,500 ly while their data cards keep the true distances; 55 Cancri's note claims a 5-planet system while its planet list shows four; Barnard's Star shows one of its four confirmed planets.

Astronomy Wave added 23 November 2026: eight guest exhibits built by Google Antigravity (Gemini) at Steven Powell's direction, shipped byte-for-byte unchanged (SHA-256 in `../../provenance/tonights-sky.json`), each with its back-door lesson and audit by Muse: `solar-orrery.html`, `solar-orrery-lesson.html`, `stellar-evolution.html`, `stellar-evolution-lesson.html`, `exoplanet-transit.html`, `exoplanet-transit-lesson.html`, `cosmology-expansion.html`, `cosmology-expansion-lesson.html`, `eclipse-tides.html`, `eclipse-tides-lesson.html`, `gravitational-lensing.html`, `gravitational-lensing-lesson.html`, `pulsar-lighthouse.html`, `pulsar-lighthouse-lesson.html`, `protoplanetary-disk.html`, `protoplanetary-disk-lesson.html`. Every audit drove the shipped code headlessly. Headline findings, printed in the lessons: the orrery's periods are true to 0.03% but a probe launched at its own 44.3° Hohmann window never intercepts Mars; the cosmology Friedmann engine matches independent integrals while redshifts beyond the particle horizon are fabricated; the lensing equation is exact to three decimals but its displayed lens mass is ~2.2× low; the pulsar glitch banner announces ~10⁻⁶ while the measured jump is +0.8%; the disk's TRAPPIST-1 chain merges into a single body when driven. `index.html` gained the wave as a featured block under the Starfield Atlas, and `README.md` records the wave.

Cross-link (24 November 2026): `index.html` gained one sentence in "08 / Spacecraft overhead" pointing to the new Everyday Physics exhibit `../everyday-physics/rocketry-thrust.html` (Rocketry & Thrust — the rocket equation, the Δv to orbit, and why the station keeps missing the Earth). Navigation only; no sky behaviour changed. Changed files: `index.html`, `COLLECTION.md`.

## Backyard Radio Telescope Plan — Rev 2 page · 25 November 2026

The plan grew a page of its own: `backyard-radio-telescope.html` carries the complete Rev 2 text (Rev 1: 4 November 2026, prepared with Muse; Rev 2 engineering edition: 25 November 2026, prepared by Steven Powell with Google Antigravity — the offset-angle, buried-coax DC and spillover traps, exact biquad and cantenna feed blueprints, bandpass calibration, Doppler rotation science, and the honest correction that Cassiopeia A waits for Stage 4), topped by `backyard-radio-telescope-banner.webp` (Steven's commission: the dish, the laptop showing the H I peak at 1420.405 MHz, and the telescope under the Milky Way; generated with Muse's image tools — the wooden sign's dates in the artwork are the image model's invention, not the family's record, and Steven kept the image as made). `downloads/backyard-radio-telescope-plan-rev2.pdf` is the printable Rev 2 (rendered from the page); the Rev 1 `downloads/backyard-radio-telescope-plan.pdf` stays in place as the historical original and is linked from the page as such. The download card in `index.html` now points to the page and carries Rev 2 facts (Stage 1 ~$125–$195, 18° × 25° beam, Cas A deferred to Stage 4); Space Camp, Satellite Watch and the Radio Room link the page too, and the hub/catalog wording changed from "download" to "read" the plan. Changed files: `backyard-radio-telescope.html`, `backyard-radio-telescope-banner.webp`, `downloads/backyard-radio-telescope-plan-rev2.pdf`, `index.html`, `COLLECTION.md`.


## 2026-11-25 — Is the Earth Flat? (Steven's original, Muse build)

New: `is-the-earth-flat.html` (the game: five classic proofs benched, deflection deck, Final Experiment finale) and `is-the-earth-flat-lesson.html` (the audit: 25/25 checks, every figure recomputed independently, full play-through driven through the real controls). `index.html` gained the game's card at the head of the grid. Designed by Steven Powell from the public arguments; built by Muse.

Intro added 2026-11-25: Steven\u2019s own words on assumption-as-map now open `is-the-earth-flat.html` as the designer\u2019s note, verbatim at his standing rule.
## Hear the Hydrogen Line — companion exhibit · 25 November 2026

New original exhibit, built by Grok Bot at Steven Powell's request ("Can You do both That and Hear the Hydrogen Line") and proposed by pull request for review: `hydrogen-line.html` with its back-door lesson `hydrogen-line-lesson.html` and banner `hydrogen-line-banner.webp` (drawn for the page with code — an SVG scene of a dish, the Milky Way and a spectrum, rendered to WebP; no third-party or AI-generated imagery). Five benches: the hydrogen spin flip (f₀ = 1420.405751768 MHz, λ ≈ 21.106 cm, hν = 5.87 µeV, A₁₀ = 2.8843 × 10⁻¹⁵ s⁻¹); a Doppler tuner (radio convention v = c·(f₀ − f)/f₀, positive = receding, compared with the optical and relativistic definitions); a pretend dish swept along galactic longitude over a toy face-on Galaxy, with simulated spectra and seeded radiometer noise for 0.8 m, 3 m and 25 m dishes and a pencil beam, plus an uncorrected-motion slider for the LSR lesson; the tangent-point method building the rotation curve (R₀ = 8.2 kpc after Bland-Hawthorn & Gerhard 2016; V₀ = 230 km/s, rounded from Eilers et al. 2019; flat curve as a stated simplification, Kepler curve for contrast); and a backyard-dish calculator (beam ≈ 70°·λ/D, ΔT = T_sys/√(Bτ), the Sun at an assumed 50 sfu, Cassiopeia A at ≈ 1,700 Jy). One marked core (`HI-CORE`) drives the page and runs sixteen proofs live; `tests/hydrogen-line.test.cjs` runs the same core in Node and checks it agrees with `radio.js` (same R₀, V₀ and f₀). The page loads nothing from the network, keeps browser zoom, and honours reduced motion. No personal details. `index.html` gained a companion card in "09 / Radio astronomy" and one onward line in the hydrogen card; `backyard-radio-telescope.html` gained a companion-exhibit button (inside the print-hidden downloads row) and a footer link — navigation only, plan text unchanged, and `downloads/backyard-radio-telescope-plan-rev2.pdf` was not re-rendered. Changed files: `hydrogen-line.html`, `hydrogen-line-lesson.html`, `hydrogen-line-banner.webp`, `tests/hydrogen-line.test.cjs`, `index.html`, `backyard-radio-telescope.html`, `README.md`, `COLLECTION.md`.

Merge pass (2026-11-25): PR #11 merged into a main that had moved (Is the Earth Flat?). Count syncs: Full Index 431, sitemap 473, Nerd Heaven shelf 165 with `sw.js` at nerd-heaven-v55, Java heading at one hundred sixty-four. `hydrogen-line.html`: Doppler slider wiring fixed under Steven\u2019s sanction (one line; hash chain in the lesson) and the \u201CHear it for real\u201D PICTOR reference section added at his direction. `hydrogen-line-lesson.html`: merge-pass section records both.

## Addendum — 2026-11-25 (late): Cas A figure corrected

`backyard-radio-telescope.html`: the Cas A flux was corrected from the 1960s-epoch ~2,400 Jy to
~1,700 Jy today (the source fades ~0.7% a year), and the derived dish warming from ~0.3 K to ~0.2 K,
matching the Hydrogen Line lesson's own figure. `hydrogen-line-lesson.html`'s parenthetical about
the plan's figure was updated to record the correction. Steven's call, executed under his green
light on the whole Bench board.

## Addendum — 2026-11-26: Touch directions pass

`is-the-earth-flat.html` gained an "On a touch screen:" line in its Help (every bench is
buttons and sliders — the whole game plays by tap), part of the collection-wide pass Steven
asked for on 2026-11-25.

## Addendum — 2026-11-26: The fence sign tells the truth now

`backyard-radio-telescope-banner.webp` was edited in place (an image edit, everything else in
the scene untouched): the wooden sign's invented dates — "For Grandpa — 1954–2023", which the
image model made up — now read "For Grandpa Henry / WA6ZMV · since 1956 / We finally listened
to the stars". Henry Douglas Powell, WA6ZMV, was a ham from 1956 until his death in 2006; the
sign now carries his callsign and his real start year instead of invented ones. Verified by
reading the edited sign at full zoom before shipping.


Forum link (26 November 2026): `index.html` gained the collection's Join our Forum line (Steven's Google Group — anyone may ask to join, members post), the feedback door he asked to have everywhere.

## Screen sizes (2026-11-27 evening)

`is-the-earth-flat.html` gained through the across-the-board rollout: Is the Earth Flat? gained SIZE / FULL SCREEN / POP OUT (display only). Audited: the bench grows 934 to 1,480 px with zero page errors; the benches are button-and-slider driven, so nothing about the experiments changes at scale.. The choice is remembered per page; full-screen buttons call the standard API and Steven's click is their receipt.

## Screen sizes (2026-11-27 evening)

The across-the-board rollout reached this room: `gravitational-lensing.html`, `hydrogen-line.html`, `index.html`, `solar-orrery.html`, `starfield-atlas.html` gained the display-only screen controls (SIZE / FULL SCREEN / POP OUT above the stage, the choice remembered per page). Full-viewport exhibits whose canvas already fills the screen honestly carry only FULL SCREEN and POP OUT; DOM and SVG stages take the same bar fitted to their stage element. Audited page by page with zero page errors. No page machinery was touched — the controls are appended display blocks only.


## Addendum — door home (2026-12-04 evening, Steven's path rule)

The VR planetarium's Exhibits wing entry that pointed at the VR School now points at the VR Zone (`vr.js` EXHIBITS: "THE VR ZONE — back to the entrance hall", `../vr-zone/index.html`) — Grok's build, retargeted at Steven's explicit direction. The provenance map also now tracks `vr.html` and `vr.js` (52 → 54 files); they had shipped untracked.

## Addendum — the theatre takes its place in the path (2026-12-04 night, Steven's order)

Grok's Planetarium Theatre (PR #23, merged 19:03 ET as a beta: the dome, one console, the Stellarium show player — 23 of 25 tested scripts run clean, the other two are endless loops on purpose — four bundled public-domain shows plus Grok's own "The Sky Time Machine") was wired into the path the same night at Steven's word. The theatre's console header gained a "← THE VR ZONE" button (`theatre.js`, its own UI idiom) and its 2D help bar a matching link (`theatre.html`), so the theatre obeys the path rule like every other room. The Dream Room's side door (see the vr-zone COLLECTION.md) opens into it. The provenance map now tracks all 31 theatre files (85 total) — PR #23 had shipped them untracked. Muse has not audited the theatre's contents; Grok's 33 checks and Steven's Quest test are its receipts.

## Addendum — the shared session (2026-12-04 night, Steven's order)

Steven's design call: the shared sky is "essentially just a moving game state," so the theatre now speaks the Save Agent's pattern to the session server in the VR Zone (`../vr-zone/session-server.py`, its own record there). `theatre.js` (Grok's file, changed here at Steven's explicit order) gained a session engine: in PRESENT mode it publishes the console state about every 1.3 s — place, clock epoch + rate, sky layers, survey, spotlight, and the show's selection/state/speed; in FOLLOW mode it polls and applies the same state, compensating clock drift from the rate, and while a show plays the presenter publishes show-only state so each follower's own player drives its own dome. The SHOWS tab carries the controls at its top: PRESENT / FOLLOW / OFF with a status line. Seam: `window.Theatre.session` (`set`, `mode`, `snapshot`, `apply`, `status`). Inert when no server answers, so the public site is unaffected. Hashes for `theatre.js`: as wired in the path pass, sha256 `4f769a89a91b552759ef15cfce0beefae68693eca493106d70eadae4426a9999` → with the session wiring, sha256 `c2c1c05edb2da7a5e500e37678010532bdeb5ad142aacd228d3ae54c05c52aca`. Audit: the two-client headless run recorded in the vr-zone COLLECTION.md — place, rate, clock, and show state all mirrored; no exceptions.

## Addendum — the mirrored walk, fixed in vr.html and the theatre (2026-12-04 late)

The same template defect Steven reported across the walkable rooms (see the vr-zone COLLECTION.md for the mechanism and the bench proof): the stick-move direction was negated in `vr.html` and in the theatre's `theatre.js` stickMove. Guest files, changed at Steven's report under the standing sanction for one-line fixes. Hashes: `vr.html` sha256 `97321896edc9339302d78fb3cebde13306010007fd2107ba9a2228f434528dcf` → `e2db6aad44778701fdd20394873fa13cfedb7db999f2cf4d042cfc47ebfb6fdf`; `theatre.js` sha256 `c2c1c05edb2da7a5e500e37678010532bdeb5ad142aacd228d3ae54c05c52aca` (with the session wiring) → `256a9166480e8665514e63865cc298f29dac55401b0a7352580b809522fd6177`. The false mechanism comment in `vr.html` was corrected with the code.

## Addendum — a real Mars globe in the theatre (2026-12-07)

Steven's go-ahead: "If you have better Mars maps you are welcome to update the Planetarium code with them." In the theatre's Spotlight, Mars was a 500 × 500 px Hubble disc (`theatre-img/mars.jpg`, 19.6 KB). It is now a lit 3D globe built from a 4096 × 2048 colour map (`theatre-img/mars-color-4096.jpg`, Viking MDIM 2.1) and a 2048 × 1024 relief bump map (`theatre-img/mars-bump-2048.jpg`, MGS MOLA), both NASA/USGS public domain (see `THIRD-PARTY.md`). Changed files: `theatre-data.js` (the Mars SPOT entry gains a `globe` block, a new credit and caption), `theatre.js` (new `buildGlobe()`, rendered once off-screen to a 1024 px picture; `showPicture()` and `openSpot()` carry the `globe` block; if either map fails to load, the old Hubble photo is shown with its own credit), `THIRD-PARTY.md`, and `tests/check-package.py` (the two map files must be present). The Hubble photo is kept as the fallback. The collection ZIP `../../downloads/tonights-sky.zip` was rebuilt for this change.

## The Spectrum Bench · 10 December 2026

New bench: `spectrum-bench.html` + `spectrum-bench-lesson.html` + nine survey cutouts in `spectrum-data/`. Steven's design, from the night of Dec 9–10: he came in from a clouded-out telescope session to the "0.0035% of the spectrum" meme and asked for a workbench using real telescope data that would "dial up the visual add (not overwrite)" — the visible view untouched underneath, each invisible band faded in on top of the same sky. Built that night by Muse: two fields (Orion M42, Crab M1), each a stack of real survey cutouts cut by the CDS hips2fits service onto one shared frame per field (SDSS/DSS2 visible base; 2MASS + WISE infrared, ROSAT X-ray, NVSS radio as screen-blended layers), a dial per band, a master dial, presets, and a spectrum strip that lights bands as they rise. Honest edges printed on the page and in the lesson: false colour admitted (the surveys' own mappings), resolution differences are the instruments' own, and two bands are absent with reasons — GALEX never photographed the Orion field (its cutout came back pure white, mean 255 / variance 0, caught by the pre-shelving signal check) and Fermi's gamma view of the Crab is a featureless wash at that field size. Audit: dials driven through the page seam (opacities exact), field switch clean, alignment verified by eye on the Orion pair, zero page errors. Steven named the VR planetarium as its future setting the same breath — a port is future work at his word. Files: `spectrum-bench.html`, `spectrum-bench-lesson.html`, `spectrum-data/` (9 images), `index.html`, `THIRD-PARTY.md`, `COLLECTION.md`.
