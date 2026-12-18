# The Games Relay

A small relay on the home network that brokers two-player, turn-based
games — and a mall-scale VR chess room plus a plain browser seat as its
first game. Steven Powell's design: he had been waiting to build the
relay; chess, checkers and backgammon are the games that lend
themselves to a VR volume when two can play. Chess ships first.

Files: `games_relay.py` (the relay — one file, Python standard library
only, port 8947), `chess-engine.js` (the shared rules, extracted from
Zenith Chess in the Games Room), `chess-vr.html` (the room),
`chess.html` (the browser seat), `index.html` (landing),
`lesson.html` (the lesson).

Run it: `py -3.12 games_relay.py` on any PC on the network, then open
`https://<that-pc>:8947/` wherever a seat is wanted — a headset browser,
a desktop, a phone. The relay serves the pages itself over HTTPS (it
makes a self-signed certificate on first run, because the headset
browser requires a secure connection for VR; the first visit on each
device shows a certificate warning — accept it once), so pages and API
are same-origin and no private-network fence is crossed. Create a game
at one seat (you take White), read the six-letter code aloud, and the
other seat joins as Black. Spectators can watch by code.

The relay enforces turns only; it knows seats, not chess. Legality
lives in `chess-engine.js`, byte-identical in both clients, so the two
seats can never disagree about the position. Games are held in memory —
restarting the relay clears the tables.

The room: an eight-metre board you stand on, life-size pieces built
from primitives, walls and ceiling carrying the game — the Deep Blue
match of 1997 on the west wall (its Game 6 diagram is drawn by
replaying the game through the shared engine), the Shannon number and
the game-tree math on the east wall and overhead. Flight is built in:
rise above the board and look down, the way chess is usually played.
Input is the Cathedral pattern — one gesture-guarded press, however
the pull arrives — and movement reads the scene camera's world
direction, the only correct source in WebXR.
