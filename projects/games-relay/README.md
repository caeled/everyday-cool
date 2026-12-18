# The Games Relay

A small relay on the home network that brokers two-player, turn-based
games — a mall-scale VR chess room plus a plain browser seat as its
first game, and a full-size backgammon table (VR room + browser seat)
as its second. Steven Powell's design: he had been waiting to build
the relay; chess, checkers and backgammon are the games that lend
themselves to a VR volume when two can play. Chess shipped first;
backgammon jumped the queue at Steven's word. Checkers is still
foreseen.

Files: `games_relay.py` (the relay — one file, Python standard library
only, port 8947), `chess-engine.js` (the shared chess rules, extracted
from Zenith Chess in the Games Room), `chess-vr.html` (the chess
room), `chess.html` (the chess browser seat), `backgammon-engine.js`
(the shared backgammon rules, written for the relay),
`backgammon-vr.html` (the backgammon room), `backgammon.html` (the
backgammon browser seat), `index.html` (landing), `lesson.html`
(the lesson).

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

Backgammon differs in one honest way: the relay owns the dice. A roll
is a server action (`POST /api/roll`, turn seat only, once per turn,
rolled with `secrets`), stored in the game state for both seats to
read; `POST /api/done` ends the turn, and the relay caps a turn at
four checker moves. Legality — blocked points, hits, the bar, the
higher-die rule, bearing off — lives in `backgammon-engine.js`, run
identically by both seats, under the same trust model as chess: the
relay enforces turns and dice, the shared engine enforces the game.
White (the creating seat) opens; there is no opening roll-off and no
doubling cube yet — the cube is the named next step, and the lesson
says so. The backgammon room is a full-size table you stand over:
thirty checkers, dice as true pip-faced cubes, five thousand years of
the game on the west wall, the shots table and the bar-entry odds on
the east wall and the ceiling.

The room: an eight-metre board you stand on, life-size pieces built
from primitives, walls and ceiling carrying the game — the Deep Blue
match of 1997 on the west wall (its Game 6 diagram is drawn by
replaying the game through the shared engine), the Shannon number and
the game-tree math on the east wall and overhead. Flight is built in:
rise above the board and look down, the way chess is usually played.
Input is the Cathedral pattern — one gesture-guarded press, however
the pull arrives — and movement reads the scene camera's world
direction, the only correct source in WebXR.
