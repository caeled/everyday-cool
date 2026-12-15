# IPTV Viewer

A channel-surfing viewer for publicly available internet television, with the
lesson attached — commissioned by Steven Powell (December 2026) on the grounds
that the thousand existing viewers treat the machinery as a trade secret.

Files: `index.html` (landing), `iptv-viewer.html` (the viewer),
`iptv-lesson.html` (the lesson), `how-tv-works.html` (the bench),
`milestone-reel.html` (the Milestone Reel: 22 milestones in the computer's
history, tuned as embeds from the Internet Archive and YouTube, each verified;
two stops are doors into the Archive's vaults where no embeddable copy of the
period footage exists).

The viewer fetches channel lists live from the iptv-org community database
(https://iptv-org.github.io/iptv/ — streams broadcasters publish openly),
parses the M3U text in the browser, and plays HLS via hls.js (CDN) or the
browser's native HLS. Nothing is hosted, proxied, restreamed, or recorded;
favourites live in the visitor's localStorage. A plain-words log under the
screen narrates each step — list fetched, ladder rungs, rung changes, and a
diagnosis in ordinary language when a channel refuses (rotted link, CORS,
mixed content, unsupported format).

The Weird Cable section shelves *programmed* projects — Spelunkr, EarthCam,
WindowSwap, Drive & Listen, Radio Garden, the Internet Archive — as outbound
doors. Spelunkr in particular refuses embedding in its own response headers
(`frame-ancestors 'self'`, `x-frame-options: SAMEORIGIN`); the door is the
respectful shape, and the lesson says so.

Bring-your-own lists: paste any M3U URL, or link with `?src=<playlist-url>`.

Part of the Everyday Cool collection: https://caeled.github.io/everyday-cool/
