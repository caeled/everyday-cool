# Collection origin

Original converter found in Steven Powell’s Downloads with his authorization on 6 October 2026. The two supplied copies were byte-identical. Original bytes are preserved in `original-converter.html.txt`, recorded in `../../provenance/numbers-in-the-wild.json`. No upstream Git commit or separate maintained website is claimed.

The expanded workshop is a new collection version: bounded canonical conversion in both directions, step explanations, notation comparison, illustrated clock arithmetic, GCD/equal packs, proportional recipe scaling, classroom connections, practice challenges, accessibility labels and source/license notices. The original reference file is unchanged and is not used as executable workshop code.

Banner added November 15, 2026: numbers-banner.jpg (AI/robots theme), part of the collection-wide banner pass.

Local change (18 November 2026, when Everyday Chemistry joined the collection): one reciprocal link added to this room's Keep Going list, pointing to Everyday Chemistry — the counting cousin in the other direction. Changed file: `index.html` (the one added list item) and this `COLLECTION.md` (this note).

Documentation update (20 November 2026): at Steven Powell's direction, `index.html` gained a professional Documentation & source panel with the room README, GitHub source, sources and limitations, workshop download, collection documentation index, and curator profile link. Changed files: `index.html`, `COLLECTION.md`. The addition is documentation and navigation only; no lesson content or workshop behaviour was changed.


Game added 22 November 2026: `yahtzee.html` and `yahtzee-lesson.html` — Yahtzee, built by Muse at Steven Powell's direction. Full classic rules with Yahtzee-bonus joker rules; all probabilities computed by exact enumeration (252-multiset engine, multinomial weights); the build's 42-check proof suite passed, including P(Yahtzee in a full turn, best play) = 4.6029% and the hold advisor's expected values matched against an independent brute force. `index.html` gained the Yahtzee nav link and section 07.

Staleness fix, 22 November 2026: `yahtzee-lesson.html` — the history line corrected: Yahtzee was sold by the E.S. Lowe Company from 1956; Milton Bradley bought Lowe in 1973.

Cross-link added 24 November 2026, at Steven Powell's direction: `index.html` gained a "When the small numbers grow up" section directly under the hero (plus a matching hero-nav link), pointing across the hall to the Math Deep Dives in Everyday Math — the section anchor `../everyday-math/index.html#deepdives` and the three dive pages named individually: Algebra, Geometry, Trigonometry. Changed files: `index.html` and this `COLLECTION.md` (this note). The imported original, `original-converter.html.txt`, is untouched; its hash in `../../provenance/numbers-in-the-wild.json` was re-verified unchanged in the map's sha256 format.

Cross-link added 25 November 2026: `index.html` — the "When the small numbers grow up" section now names the fourth Math Deep Dive, Calculus Without Fear, in its paragraph and links it beside Algebra, Geometry and Trigonometry. Changed files: `index.html` and this `COLLECTION.md` (this note). The imported original, `original-converter.html.txt`, is untouched.


Forum link (26 November 2026): `index.html` gained the collection's Join our Forum line (Steven's Google Group — anyone may ask to join, members post), the feedback door he asked to have everywhere.
## The Mines hint (24 December 2026)

Mines gained a **💡 Hint** button. `mines.html`'s core gained `findHint`, which reads only what the player can see (the revealed numbers, the mine count, and the player's flags) and never looks at the hidden field. It returns the simplest proof it can find. First come the two single-number patterns a player can learn: a number whose flags are complete (its other covered neighbours are safe), and a number with exactly that many covered neighbours (all of them are mines). Then the existing forced-guess checker runs, under a shared node budget, for longer chains. When nothing can be proved, the hint says so plainly and calls it a forced guess. When the flags contradict the numbers, it says a flag is wrong rather than reasoning from it. The board outlines the proved square (gold for safe, red for a mine) and rings the number that proves it. The status line, now `aria-live`, explains the step in the lesson's census language and keeps a hint count. A won game reports how many hints were asked. The control-strip help text names the button. New `test-mines.cjs` extracts the core from `mines.html` and plays 75 seeded Easy and Hard games using only the hint: every one of the 3,445 safe and mine claims matched the hidden field, there were no detonations, and both single-number rules and the longer-chain search were each exercised. It also checks the not-yet-planted, wrong-flag and nothing-left cases. A separate timing run on Epic boards (3,752 hints) peaked at 11 ms. Built by Perplexity Computer at Steven Powell's direction. Changed files: `mines.html`, `test-mines.cjs` (new), `COLLECTION.md`.
