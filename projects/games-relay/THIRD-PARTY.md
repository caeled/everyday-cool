# Third-party components — The Games Relay

- **A-Frame 1.7.0** (https://aframe.io) — loaded from the A-Frame CDN
  (`https://aframe.io/releases/1.7.0/aframe.min.js`), MIT licensed. The
  chess room's WebXR scene, laser controls and raycasting are A-Frame's;
  everything built on it here is original to this project.
- **The chess rules are in-house, not third-party:** `chess-engine.js`
  is extracted verbatim from Zenith Chess
  (`projects/games-room/zenith-chess.html`, an Everyday Cool original by
  Steven Powell) so the VR room and the browser seat share one rules
  source. The extraction adds coordinate-notation helpers
  (`moveToCoord`, `findLegalMove`, `applyCoord`, `gameStatus`) written
  for this project.
- The Deep Blue wall panel's game is the historical record: Game 6 of
  the 1997 Kasparov–Deep Blue rematch, replayed through the shared
  engine at page load; the diagram drawn is the position the rules
  produce. The perft position counts and the Shannon number on the east
  wall are the standard published figures (Claude Shannon, 1950).
- `games_relay.py` uses only the Python 3 standard library. No other
  code, assets, fonts or services are involved; the pages make no
  external calls besides the A-Frame CDN script above.
