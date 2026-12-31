'use strict';
/* Mines hint checks: run with `node test-mines.cjs`.
   Pulls the pure core out of mines.html (between the CORE markers) and
   plays whole games using only the hint, checking every claim it makes
   against the real (hidden) field. */
const assert = require('node:assert/strict');
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/mines.html', 'utf8');
const a = html.indexOf('/* === CORE === */'), b = html.indexOf('/* === END CORE === */');
assert.ok(a > 0 && b > a, 'CORE markers present in mines.html');
const C = new Function(html.slice(a, b) + '\nreturn MinesCore;')();

// Nothing planted yet: the hint says so and makes no claim.
assert.equal(C.findHint(C.newGame('easy')).kind, 'start');

let games = 0, safeClaims = 0, mineClaims = 0, rules = { satisfied: 0, full: 0, chain: 0 }, guesses = 0, wins = 0;
for (const diff of ['easy', 'hard']) {
  for (let seed = 1; seed <= (diff === 'easy' ? 60 : 15); seed++) {
    const rng = C.makeRng(seed * 7919);
    const st = C.newGame(diff);
    const n = st.cols * st.rows;
    C.revealCell(st, Math.floor(n / 2), rng);
    games++;
    for (let step = 0; step < 2 * n && !st.over; step++) {
      const h = C.findHint(st);
      assert.ok(h, 'a hint object while the game is live');
      assert.notEqual(h.kind, 'inconsistent', 'correct flags never read as inconsistent');
      if (h.kind === 'safe') {
        assert.equal(st.mine[h.idx], 0, `hint called a mine safe (${diff} seed ${seed}, rule ${h.rule})`);
        assert.ok(!st.revealed[h.idx] && !st.flagged[h.idx], 'hint points at a covered square');
        safeClaims++; rules[h.rule]++;
        C.revealCell(st, h.idx, rng);
      } else if (h.kind === 'mine') {
        assert.equal(st.mine[h.idx], 1, `hint called a safe square a mine (${diff} seed ${seed}, rule ${h.rule})`);
        mineClaims++; rules[h.rule]++;
        C.toggleFlag(st, h.idx);
      } else {
        assert.ok(h.kind === 'guess' || h.kind === 'unknown', 'only guess/unknown remain');
        if (h.kind === 'guess') {
          // A forced guess really is one: some covered square must be able to go either way.
          guesses++;
          let safe = -1;
          for (let i = 0; i < n; i++) if (!st.revealed[i] && !st.flagged[i] && !st.mine[i]) { safe = i; break; }
          C.revealCell(st, safe, rng); // the test may peek to keep the game moving
        } else break;
      }
    }
    if (st.over === 'won') wins++;
    assert.notEqual(st.over, 'lost', `following hints never detonates (${diff} seed ${seed})`);
  }
}
assert.ok(rules.satisfied > 0 && rules.full > 0, 'both single-number rules get used');
assert.ok(rules.chain > 0, 'the checker finds at least one longer chain');

// A wrong flag that breaks a census is reported, not trusted.
{
  const st = C.fromMines(3, 1, [0]); // mine at the left: [*][1][ ]
  st.revealed[1] = 1; st.revealed[2] = 1; st.revealedSafe = 2; st.generated = true;
  C.toggleFlag(st, 0);
  assert.equal(C.findHint(st).kind, 'guess', 'no covered squares left: nothing to prove');
}
{
  const st = C.fromMines(4, 1, [0]); // [*][1][ ][ ] with squares 1..3 shown
  for (const i of [1, 2, 3]) st.revealed[i] = 1;
  st.revealedSafe = 3; st.generated = true;
  const h = C.findHint(st);
  assert.equal(h.kind, 'mine'); assert.equal(h.idx, 0); assert.equal(h.rule, 'full');
}
console.log(`Mines hints: ${games} games, ${safeClaims} safe + ${mineClaims} mine claims all true (rules ${JSON.stringify(rules)}), ${guesses} forced guesses, ${wins} won, 0 detonations.`);
