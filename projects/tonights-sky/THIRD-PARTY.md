# Sources, credits, and model limits

## Bundled data and code

- **Yale Bright Star Catalogue, 5th revised edition** (D. Hoffleit and W. H. Warren Jr., 1991; Yale University Observatory / NASA Astronomical Data Center), retrieved as the `heasarc_bsc5p` table from NASA HEASARC: https://heasarc.gsfc.nasa.gov/W3Browse/star-catalog/bsc5p.html . `sky-data.js` keeps the 903 stars of magnitude 4.5 and brighter (positions rounded to 0.01°, magnitude, B−V colour, HR number, Bayer/Flamsteed label). The catalogue is a freely distributed scientific data set; credit is retained here. T Coronae Borealis (HR 5958) is left out because the catalogue lists it at its 1946 outburst brightness.
- **d3-celestial** constellation stick figures (`constellations.lines.json`) and names (`constellations.json`), Copyright (c) 2015, Olaf Frohn, https://github.com/ofrohn/d3-celestial , BSD 3-Clause License. Reduced and rounded in `sky-data.js`. The licence text:

  > Copyright (c) 2015, Olaf Frohn. All rights reserved.
  > Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
  > 1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
  > 2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
  > 3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.
  > THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

- **satellite.js 5.0.0** (SGP4/SDP4 orbit propagation), (c) 2013 Shashwat Kandadai and UCSC, https://github.com/shashwatak/satellite-js , MIT License; unmodified minified build in `vendor/satellite.min.js`, licence in `vendor/satellite-js-LICENSE.md`. SGP4 follows Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3" (AIAA 2006-6753).
- **Satellite orbits** (two-line element sets) in `satellites-tle.js`: CelesTrak, https://celestrak.org/ (Dr T.S. Kelso), GP data groups `stations` and `starlink`, fetched 14 November 2026. Orbital data originates with the U.S. Space Force via Space-Track; CelesTrak redistributes it for public use. Included: the ISS, all 24 satellites of Starlink launch 2026-159, and a sample of 48 other Starlink satellites. No SpaceX Dragon was flying free on that date. The optional **Refresh orbits** button requests the same two public lists from celestrak.org; no location or personal data is sent.
- **Backyard radio telescope plan** (`downloads/backyard-radio-telescope-plan.pdf`, 4 pages, 4 November 2026): supplied by Steven Powell and shipped unchanged (SHA-256 recorded in `../../provenance/tonights-sky.json`). "Plan prepared November 4, 2026, with Muse. The dish, the mount, and the idea are the family's." The idea is Henry Douglas Powell's, a ham radio operator since 1956. It is not covered by this workshop's MIT/CC BY notices unless Steven says so; ask before reusing it elsewhere. A related photo post is linked, not copied: https://www.facebook.com/photo?fbid=10244026378851229&set=a.1174251832908 (Facebook; may require a login).

## Planetarium Theatre (`theatre.html`, proposed 4 December 2026)

The theatre reuses this workshop's engine unchanged (`astro.js`, `sky-data.js`, `objects.js`, `radio.js`). Its own files are `theatre.js` (the room), `theatre-data.js` (places, time trips, pictures, surveys), `theatre-ssc.js` (a small interpreter for Stellarium show scripts; it never uses `eval`), `theatre-shows.js` and the `theatre-shows/` and `theatre-img/` folders. Original code MIT; original writing CC BY 4.0. A-Frame 1.7.0 (MIT) is loaded from aframe.io, as in `vr.html`.

Two changes by Muse, at Steven Powell's direction (2026-12-04): `theatre.js` gained a shared-session engine (PRESENT / FOLLOW / OFF in the SHOWS tab; `window.Theatre.session`) that exchanges console state with the VR Zone's `session-server.py` — no theatre content, show, or engine behaviour was altered — and, later the same night, its stickMove walking direction was negated to fix the mirrored walk Steven reported across the collection's rooms. Delivered sha256 `4f769a89a91b552759ef15cfce0beefae68693eca493106d70eadae4426a9999` → with the session engine, sha256 `c2c1c05edb2da7a5e500e37678010532bdeb5ad142aacd228d3ae54c05c52aca` → with the walk fix, sha256 `256a9166480e8665514e63865cc298f29dac55401b0a7352580b809522fd6177`. The full record is this project's COLLECTION.md.

**Sky survey on the dome (hosted).** `theatre-img/sky-eso-milky-way-4096.jpg`: "The Milky Way panorama", ESO/S. Brunier, https://www.eso.org/public/images/eso0932a/ , CC BY 4.0. Changes: reduced to 4096 × 2048 and re-registered to galactic coordinates for this theatre (a smooth warp of about 2–3° fitted against the Mellinger survey, so its stars sit on the catalogue stars to about 0.1°).

**Sky surveys streamed on demand (not copied here).** Picked on the SKY tab, fetched from the CDS hips2fits service (Centre de Données astronomiques de Strasbourg, Université de Strasbourg/CNRS; https://alasky.cds.unistra.fr/hips-image-services/hips2fits ; a mirror at alaskybis is the fallback): the Mellinger Milky Way Panorama (© Axel Mellinger, all rights reserved; streamed only), the Digitized Sky Survey 2 (STScI/NASA, coloured by CDS) and 2MASS (University of Massachusetts and IPAC/Caltech, NASA/NSF). The same service makes the live close-up cutouts for objects without a hosted photo (M44, M7, M41, and any star or constellation). Each request carries only a sky position (RA/Dec), a field of view and a picture size. No place, time or personal data is sent.

**Spotlight photos (`theatre-img/`)**, resized (and cropped where noted) for the dome:

| File | Object | Credit | Source | Licence |
|---|---|---|---|---|
| sun.jpg | Sun | NASA/GSFC/Solar Dynamics Observatory | https://images.nasa.gov/details/PIA26681 | NASA, public domain |
| moon.jpg | Moon | NASA (Apollo 17 crew, AS17-152-23311) | https://images.nasa.gov/details/as17-152-23311 | NASA, public domain |
| mercury.jpg | Mercury | NASA/Johns Hopkins University Applied Physics Laboratory/Carnegie Institution of Washington | https://images.nasa.gov/details/PIA15162 | NASA, public domain |
| venus.jpg | Venus | NASA/JPL-Caltech (Mariner 10, reprocessed 2020); right half of a two-panel image | https://images.nasa.gov/details/PIA23791 | NASA, public domain |
| mars.jpg | Mars (flat-photo fallback if the globe maps cannot load) | NASA and the Hubble Heritage Team (STScI/AURA); J. Bell (Cornell), P. James (U. Toledo), M. Wolff (SSI), A. Lubenow (STScI), J. Neubert (MIT/Cornell) | https://images.nasa.gov/details/PIA03154 | NASA, public domain |
| mars-color-4096.jpg | Mars globe, colour | NASA/JPL-Caltech/USGS, Viking Orbiter MDIM 2.1 global colour mosaic (232 m/px) | https://astrogeology.usgs.gov/search/map/mars_viking_mdim21_global_mosaic_232m (1 km JPEG copy via https://commons.wikimedia.org/wiki/File:Mars_Viking_MDIM21_ClrMosaic_1km.jpg) | NASA/USGS, public domain. Changes: reduced from 21339 × 10670 to 4096 × 2048, JPEG q84. Equirectangular, longitude 0 at centre |
| mars-bump-2048.jpg | Mars globe, relief (bump map) | NASA/GSFC, Mars Global Surveyor MOLA elevation, 463 m/px DEM mosaic | https://astrogeology.usgs.gov/search/map/mars_mgs_mola_dem_463m (Mars_MGS_MOLA_DEM_mosaic_global_463m.tif) | NASA/USGS, public domain. Changes: area-averaged to 2048 × 1024, heights −8,200 m to +21,300 m stretched to 8-bit grey, JPEG q88. Used only as a bump map; heights exaggerated for show |
| jupiter.jpg | Jupiter | NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley) | https://esahubble.org/images/heic1914a/ | CC BY 4.0 |
| saturn.jpg | Saturn | NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley) | https://esahubble.org/images/heic1917a/ | CC BY 4.0 |
| uranus.jpg | Uranus | NASA, ESA, CSA, STScI, J. DePasquale (STScI) | https://esawebb.org/images/weic2310a/ | CC BY 4.0 |
| neptune.jpg | Neptune | NASA, ESA, CSA, and STScI | https://esawebb.org/images/weic2214a/ | CC BY 4.0 |
| m31.jpg | Andromeda Galaxy | NASA/JPL/California Institute of Technology (GALEX) | https://images.nasa.gov/details/PIA04921 | NASA, public domain |
| m45.jpg | Pleiades | NASA, ESA and AURA/Caltech (Palomar Observatory sky survey); cropped to remove labels | https://esahubble.org/images/opo0420a/ | CC BY 4.0 |
| m42.jpg | Orion Nebula | NASA, ESA, M. Robberto (Space Telescope Science Institute/ESA) and the Hubble Space Telescope Orion Treasury Project Team | https://esahubble.org/images/heic0601a/ | CC BY 4.0 |
| m13.jpg | Hercules Cluster | ESA/Hubble and NASA | https://esahubble.org/images/potw1011a/ | CC BY 4.0 |
| m8.jpg | Lagoon Nebula | ESO/VPHAS+ team | https://www.eso.org/public/images/eso1403a/ | CC BY 4.0 |
| n869.jpg | Double Cluster | ESO/S. Brunier | https://www.eso.org/public/images/b02/ | CC BY 4.0 |
| m33.jpg | Triangulum Galaxy | ESO | https://www.eso.org/public/images/eso1424a/ | CC BY 4.0 |
| n5139.jpg | Omega Centauri | ESO | https://www.eso.org/public/images/eso0844a/ | CC BY 4.0 |
| n104.jpg | 47 Tucanae | ESO | https://www.eso.org/public/images/eso0620a/ | CC BY 4.0 |

NASA does not endorse this site. ESA/Hubble, ESA/Webb and ESO images are used under CC BY 4.0 with the credits above; no endorsement is implied.

**Show scripts (`theatre-shows/`).** From the Stellarium project's `scripts` folder (https://github.com/Stellarium/stellarium/tree/master/scripts , master at commit 8149c83, fetched 4 December 2026). Each file's own header says "License: Public Domain". They are shipped unchanged:

- `binocular_highlights.ssc`: "Binocular Highlights", Alexander Wolf (its tour follows Gary Seronik's book *Binocular Highlights*).
- `planets_tour.ssc`: "Planet Objects Tour", C. Gaudion, Alchymylab.
- `zodiac.ssc`: "Zodiac", Matthew Gates.
- `constellations_tour.ssc`: "Constellations Tour", Alexander Wolf.
- `i18n.inc` (Alexander Wolf) and `common_objects.inc` (Matthew Gates, Alexander Wolf): helper files those scripts include.

`time_machine.ssc` ("The Sky Time Machine") is original to this theatre (MIT / CC BY 4.0). Stellarium itself is GPL-licensed; none of its program code is copied here. The interpreter is an independent implementation that reads the documented script commands.

**More shows (links only).** The Stellarium scripts folder and scripting guide (https://stellarium.org/doc/head/scripting.html), and the fulldome video archives of ESO (https://www.eso.org/public/videos/archive/category/fulldome/), ESA/Hubble (https://esahubble.org/videos/archive/category/fulldome/) and NOIRLab (https://noirlab.edu/public/videos/archive/category/fulldome/), and the Fulldome Database (https://fddb.org/). Links checked 4 December 2026. These are external sites with their own terms.

**What is not here.** No live telescope or solar feeds. NASA's image library, the SDO "latest" images and Helioviewer don't send the cross-origin permission a WebGL page needs to draw their pictures, so those photos are hosted copies instead. Precession is included; proper motion is not. Dates before 1582 use the proleptic Gregorian calendar.

## Methods and reference values

- Skywatch (`sky.py`, Steven Powell, Bordeom repository, commit 3891b43, 10 November 2026): the orbital elements, Moon perturbation terms, precession, magnitude formulas, red night mode, deep-sky list and several self-test cases were ported from it to JavaScript.
- Paul Schlyter, "How to compute planetary positions", https://stjarnhimlen.se/comp/ppcomp.html (orbital elements and perturbations).
- Jean Meeus, *Astronomical Algorithms*, 2nd ed., Willmann-Bell, 1998 (Julian day, sidereal time, precession, planet magnitudes).
- Test reference positions: NASA/JPL Horizons, https://ssd.jpl.nasa.gov/horizons/ , queried 14 November 2026. Test reference satellite passes: Skyfield 1.55 and python-sgp4 2.27 (Brandon Rhodes, MIT). Neither is bundled.
- Radio source positions and rough flux densities: standard values (e.g. Baars et al. 1977 for Cas A, Cyg A, Tau A, Vir A). Galactic coordinate pole: IAU 1958 system in J2000. Pulsar periods: ATNF Pulsar Catalogue values, rounded.
- Distances to stars are rounded modern (Hipparcos/Gaia-era) estimates; far ones are uncertain and marked "roughly".

## External links

NASA Radio JOVE, the Society of Amateur Radio Astronomers, NRAO, Green Bank Observatory, bigear.org, CelesTrak and Facebook are external sites with their own terms. Links need internet. No endorsement or affiliation is implied. No affiliation with SpaceX, NASA, or any observatory.

## Model limits

Approximate positions: Sun and planets within a few hundredths of a degree near 2026, the Moon within about 0.1–0.3°, decreasing slowly for dates far from today. Atmospheric refraction, ΔT, nutation, aberration and stellar proper motion are ignored. The Sun, Moon and planets are drawn larger than life. Twilight colours and faint-star limits are a sketch. Satellite predictions depend on orbit age (good for about 1–2 weeks) and use a cylindrical Earth shadow; brightness is not predicted. The radio sky picture, hydrogen spectrum, interferometer fringes and pulsar sounds are labelled simulations.

## Spectrum Bench survey imagery (added 10 December 2026)

The nine JPEGs in `spectrum-data/` are cutouts of public all-sky survey data, generated at build time by the CDS (Centre de Données astronomiques de Strasbourg) **hips2fits** service from these surveys: SDSS (Sloan Digital Sky Survey) and DSS2 (Digitized Sky Survey) for visible light; 2MASS (Two Micron All Sky Survey) for near-infrared; WISE (Wide-field Infrared Survey Explorer) for mid-infrared; ROSAT All-Sky Survey (RASS) for X-ray; NVSS (NRAO VLA Sky Survey) for radio. All cutouts share one requested frame per field (Orion Nebula: RA 83.8221, Dec −5.3911, 1.1° field; Crab Nebula: RA 83.6331, Dec +22.0145, 0.45° field; 760×760, TAN projection), which is what aligns the layers. Survey data are public scientific data; the surveys and CDS are credited on the bench page itself and in its lesson.
