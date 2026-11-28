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
