# The On-Call Console

The operator's desk for PowellServer, as a VR room — commissioned by Steven
Powell (December 2026) after his headset report on the flat console: its
"headset view" only widened the page, and a trigger had nothing to do.

Files: `index.html` (landing), `on-call-console-vr.html` (the room),
`lesson.html` (the lesson).

The room carries the flat console's engine unchanged in spirit: a status
board (clock, badge, the A2 disk-queue watch, drifting meters), the real
browser ping field (five hosts, timed fetches from the visitor's own
browser — it reports the browser's reach, in those words), and the
PowellTec tools deck: thirty PowerShell instruments on a rail, COMPOSE
printing each script to the deck screen, wrapped for the target with
Invoke-Command. Manage tools print their warning instead of a script;
no relay is connected; nothing is run from the room.

Input is the Cathedral pattern: laser clicks, hand triggerdowns and a
60 ms interval poll that reads the controllers directly all funnel into
one gesture-guarded press, so one pull counts once. A pull that touches
nothing pings the server — the bare-trigger rule, with the console's
first verb on it. A flat button strip and keyboard verbs serve the
desk-first test.
