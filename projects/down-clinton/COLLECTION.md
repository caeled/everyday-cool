# Down Clinton — collection record

## Origin (25 December 2026)

Steven's idea, in his words the day he had it: he saw a LinkedIn video by Arya Haidari — a yellow plane flying through fifty years of video-game graphics, the same scene re-rendered era by era — and said: "Now that would be a fun one... If I did one it would be a car driving down clinton in Defiance, starting with early graphics and ending at 637." Asked what 637 is, he answered: "where you turn or rather where clinton ends" — and corrected the first build an hour later: 637 is not a house, it is the road you turn on at the end of Clinton, Highway 637. The junction, the stop sign and the Ohio route shield replaced the numbered house the same day. He gave the go the same afternoon ("give it a go"), and the page was built the same day.

## The page

`index.html` is the whole exhibit: a side-view drive down a stylised Clinton Street — downtown storefronts (diner, bank, hardware, theatre), a traffic light, the Clinton Street bridge over the Maumee River, then houses, trees and lamps out to the end of the street, where the car stops at the junction and the caption lands: "End of Clinton — you turn onto 637." An Ohio route shield marks the highway.

The street is scene data (`BUILDINGS`, `TREES`, `LAMPS`, the bridge span, the Defiance water tower on the horizon); five renderers draw the same data five ways, switched by drive progress: **Wireframe** (green strokes on black, a nod to *Dungeons of Daggorath*, 1982 — Steven had been talking about that game the day before), **Pixel** (the scene rendered small and blown back up with smoothing off, chunky and proud), **Flat Polygon**, **Shaded**, and **Modern** (gradients, lit windows, clouds, a sun with a core). The year in the corner is the odometer: 1982 at the downtown end, 2026 at 637. Controls: Drive/Pause (space bar too), Start over, 1×/2× speed, a scrub slider that drags the decades back and forth under the same rooftops, Full screen, Pop out, and an About panel carrying the story. A `window.__clinton` seam exposes progress, year, era and state for the audit.

Audited before shipping with the house harness (real mouse path, localhost): all five eras sampled by progress with the era names and years correct, the end state reached at 637 with the year at 2026, Pause/Drive toggled by real button clicks, the scrub slider driven by a real click, zero page errors. Two visual fixes came out of reading the audit frames, not the code: the end caption moved up into the sky so it no longer covers the car, and the modern sun given a core disc after a cloud parked on the glow and turned it into a white oval.

Files: `index.html`, `README.md`, `COLLECTION.md`, `LICENSE`, `LICENSE-CONTENT.md`.
