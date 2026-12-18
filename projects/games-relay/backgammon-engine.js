/*
 * backgammon-engine.js -- Shared backgammon rules engine for Everyday Cool.
 *
 * Written for the Games Relay so the VR room and the browser seat share
 * one rules source, exactly as chess-engine.js does for chess. The relay
 * owns the dice (it rolls them, server-side); this file owns everything
 * the dice mean: legal moves, hits, the bar, bearing off, and the win.
 *
 * Board model: Int8Array(24). Index 0 = point 1 ... index 23 = point 24.
 * + = White checkers, - = Black checkers.
 * White moves toward lower indices (point 24 down to point 1); White's
 * home board is idx 0..5 (points 1-6) and White bears off past idx 0.
 * Black moves toward higher indices (point 1 up to point 24); Black's
 * home board is idx 18..23 (points 19-24) and Black bears off past 23.
 * pos = { b, barW, barB, offW, offB, turn } with turn 1 = White, -1 = Black.
 * move = { from, to, die, hit }: from is a point index 0..23 or BAR (-1);
 * to is a point index 0..23 or OFF (24). applyMove does NOT flip the
 * turn -- a backgammon turn is several checker moves, and the turn flow
 * (legalTurns / turnBranches) owns the flip.
 *
 * The full-turn rules live in legalTurns: a player must use as many
 * dice as the position allows, doubles give four moves, and when
 * exactly one die can be played but either die could be, the higher
 * number must be played. Clients offer only the moves legalTurns
 * allows, so the rule is enforced by construction at both seats.
 */
'use strict';

const BG_INIT = new Int8Array(24);
BG_INIT[23] = 2; BG_INIT[12] = 5; BG_INIT[7] = 3; BG_INIT[5] = 5;
BG_INIT[0] = -2; BG_INIT[11] = -5; BG_INIT[16] = -3; BG_INIT[18] = -5;

const BAR = -1;
const OFF = 24;

function createPosition() {
  return { b: new Int8Array(BG_INIT), barW: 0, barB: 0, offW: 0, offB: 0, turn: 1 };
}

function clonePos(pos) {
  return {
    b: new Int8Array(pos.b),
    barW: pos.barW, barB: pos.barB,
    offW: pos.offW, offB: pos.offB,
    turn: pos.turn
  };
}

function barOf(pos, side) { return side === 1 ? pos.barW : pos.barB; }
function offOf(pos, side) { return side === 1 ? pos.offW : pos.offB; }

function allInHome(pos, side) {
  if (barOf(pos, side) > 0) return false;
  if (side === 1) {
    for (let i = 6; i < 24; i++) if (pos.b[i] > 0) return false;
  } else {
    for (let i = 0; i < 18; i++) if (pos.b[i] < 0) return false;
  }
  return true;
}

/* Every single-checker move one die allows from this position.
 * Bar checkers must enter before anything else moves; a point held by
 * two or more opposing checkers is blocked; a single opposing checker
 * (a blot) is hit. Bearing off needs the whole side home, then an
 * exact roll, or a higher roll from the farthest occupied point. */
function movesForDie(pos, die) {
  const side = pos.turn, b = pos.b, out = [];
  const seen = new Set();
  const push = (from, to, hit) => {
    const k = from + '>' + to;
    if (!seen.has(k)) { seen.add(k); out.push({ from: from, to: to, die: die, hit: !!hit }); }
  };
  const landing = (to) => {
    const v = b[to] * side;
    if (v >= 0) return 'ok';        // empty, or our own checkers
    if (v === -1) return 'hit';     // one opposing checker: a blot
    return 'blocked';               // two or more opposing checkers
  };
  if (barOf(pos, side) > 0) {
    const to = side === 1 ? 24 - die : die - 1;
    const l = landing(to);
    if (l !== 'blocked') push(BAR, to, l === 'hit');
    return out;
  }
  const home = allInHome(pos, side);
  for (let i = 0; i < 24; i++) {
    if (b[i] * side <= 0) continue;
    if (side === 1) {
      const to = i - die;
      if (to >= 0) {
        const l = landing(to);
        if (l !== 'blocked') push(i, to, l === 'hit');
      } else if (home) {
        const dist = i + 1;
        if (die === dist) push(i, OFF, false);
        else if (die > dist) {
          let higher = false;
          for (let j = i + 1; j <= 5; j++) if (b[j] > 0) higher = true;
          if (!higher) push(i, OFF, false);
        }
      }
    } else {
      const to = i + die;
      if (to <= 23) {
        const l = landing(to);
        if (l !== 'blocked') push(i, to, l === 'hit');
      } else if (home) {
        const dist = 24 - i;
        if (die === dist) push(i, OFF, false);
        else if (die > dist) {
          let higher = false;
          for (let j = 18; j < i; j++) if (b[j] < 0) higher = true;
          if (!higher) push(i, OFF, false);
        }
      }
    }
  }
  return out;
}

function applyMove(pos, m) {
  const np = clonePos(pos);
  const side = pos.turn;
  if (m.from === BAR) { if (side === 1) np.barW--; else np.barB--; }
  else np.b[m.from] -= side;
  if (m.to === OFF) {
    if (side === 1) np.offW++; else np.offB++;
  } else {
    if (m.hit) {
      np.b[m.to] = 0;
      if (side === 1) np.barB++; else np.barW++;
    }
    np.b[m.to] += side;
  }
  return np;
}

function expandDice(roll) {
  return roll[0] === roll[1] ? [roll[0], roll[0], roll[0], roll[0]] : roll.slice();
}

/* All maximal move sequences for a multiset of remaining dice
 * (no must-use-more or higher-die filtering -- legalTurns adds those). */
function legalSequences(pos, diceLeft) {
  const seqs = [];
  const seen = new Set();
  (function rec(p, left, seq) {
    let extended = false;
    const tried = new Set();
    for (let k = 0; k < left.length; k++) {
      const d = left[k];
      if (tried.has(d)) continue;
      tried.add(d);
      const moves = movesForDie(p, d);
      for (let i = 0; i < moves.length; i++) {
        extended = true;
        const nl = left.slice();
        nl.splice(nl.indexOf(d), 1);
        rec(applyMove(p, moves[i]), nl, seq.concat([moves[i]]));
      }
    }
    if (!extended) {
      const key = seq.map(moveToStr).join(' ');
      if (!seen.has(key)) { seen.add(key); seqs.push(seq); }
    }
  })(pos, diceLeft.slice(), []);
  return seqs;
}

/* The legal full turns for a roll [d1, d2]: sequences that use as many
 * dice as any sequence can, and -- when only one die can be played but
 * each die alone could be -- only the sequences that play the higher
 * number. This is the whole of the dice law in one place. */
function legalTurns(pos, roll) {
  const seqs = legalSequences(pos, expandDice(roll));
  if (!seqs.length) return [[]];
  let maxLen = 0;
  for (const s of seqs) maxLen = Math.max(maxLen, s.length);
  let out = seqs.filter(s => s.length === maxLen);
  if (maxLen === 1 && roll[0] !== roll[1]) {
    const hi = Math.max(roll[0], roll[1]);
    const withHi = out.filter(s => s[0].die === hi);
    if (withHi.length) out = withHi;
  }
  return out;
}

/* ---------- move strings (the relay's wire format) ---------- */
function moveToStr(m) {
  const f = m.from === BAR ? 'bar' : String(m.from + 1);
  const t = m.to === OFF ? 'off' : String(m.to + 1);
  return f + '-' + t;
}

function parseMoveStr(str) {
  if (typeof str !== 'string') return null;
  const parts = str.split('-');
  if (parts.length !== 2) return null;
  const one = (s, special, val) => {
    if (s === special) return val;
    const n = Number(s);
    return Number.isInteger(n) && n >= 1 && n <= 24 ? n - 1 : null;
  };
  const from = one(parts[0], 'bar', BAR);
  const to = one(parts[1], 'off', OFF);
  if (from === null || to === null) return null;
  return { from: from, to: to };
}

/* Find the full move object (with its die and hit flag) that a wire
 * string names in this position, trying every die. */
function resolveMove(pos, str) {
  const p = parseMoveStr(str);
  if (!p) return null;
  for (let d = 1; d <= 6; d++) {
    const moves = movesForDie(pos, d);
    for (let i = 0; i < moves.length; i++) {
      if (moves[i].from === p.from && moves[i].to === p.to) return moves[i];
    }
  }
  return null;
}

/* Standard notation for the move list: points numbered 1-24 (the
 * engine's own numbering), bar/ and /off, * for a hit. */
function formatMove(m) {
  const f = m.from === BAR ? 'bar' : String(m.from + 1);
  const t = m.to === OFF ? 'off' : String(m.to + 1);
  return f + '/' + t + (m.hit ? '*' : '');
}

/* Replay a whole game log. The log carries no turn markers -- a turn
 * with no legal moves leaves no trace in it -- so the mover is read
 * off the checkers themselves: a move belongs to the side whose
 * checker it moves, and the tracked turn flips lazily the first time
 * a move names the other side. Faithful for any legal log. */
function replay(strs) {
  let pos = createPosition();
  const lines = [];
  const movers = [];
  for (const str of strs) {
    const p = parseMoveStr(str);
    if (!p) break;
    let side;
    if (p.from === BAR) side = barOf(pos, pos.turn) > 0 ? pos.turn : -pos.turn;
    else side = pos.b[p.from] > 0 ? 1 : -1;
    pos.turn = side;
    const m = resolveMove(pos, str);
    if (!m) break;
    lines.push(formatMove(m));
    movers.push(side);
    pos = applyMove(pos, m);
  }
  // Nominal next side to move (the other side from the last mover).
  // A forfeited turn leaves no trace, so callers take the real turn
  // from the relay state and set pos.turn from it before asking for
  // moves; the board, bar and off counts are the exact part.
  pos.turn = movers.length ? -movers[movers.length - 1] : 1;
  return { pos: pos, lines: lines, movers: movers };
}

/* The state of the current turn: replay this turn's played moves
 * against the turn's legal sequences and report what may come next.
 * Returns { ok, pos, nextMoves, canDone, sequences } where sequences
 * are the still-possible remainders of legal full turns. */
function turnBranches(posAtTurnStart, roll, playedStrs) {
  let matched = legalTurns(posAtTurnStart, roll);
  let cur = posAtTurnStart;
  for (const str of playedStrs) {
    matched = matched.filter(s => s.length > 0 && moveToStr(s[0]) === str);
    if (!matched.length) {
      return { ok: false, pos: cur, nextMoves: [], canDone: false, sequences: [] };
    }
    cur = applyMove(cur, matched[0][0]);
    matched = matched.map(s => s.slice(1));
  }
  const nextMoves = [];
  const seen = new Set();
  for (const s of matched) {
    if (s.length) {
      const k = moveToStr(s[0]);
      if (!seen.has(k)) { seen.add(k); nextMoves.push(s[0]); }
    }
  }
  const canDone = matched.length > 0 && matched.every(s => s.length === 0);
  return { ok: true, pos: cur, nextMoves: nextMoves, canDone: canDone, sequences: matched };
}

function gameStatus(pos) {
  const done = (side) => offOf(pos, side) === 15;
  if (!done(1) && !done(-1)) return { over: false, winner: null, score: null, kind: null, reason: null };
  const winner = done(1) ? 1 : -1;
  const loser = -winner;
  let kind = 'single';
  if (offOf(pos, loser) === 0) {
    kind = 'gammon';
    // Backgammon (the triple game): the loser still holds a checker on
    // the bar or inside the winner's home board.
    let stranded = barOf(pos, loser) > 0;
    if (!stranded) {
      if (winner === 1) { for (let i = 0; i <= 5; i++) if (pos.b[i] < 0) stranded = true; }
      else { for (let i = 18; i <= 23; i++) if (pos.b[i] > 0) stranded = true; }
    }
    if (stranded) kind = 'backgammon';
  }
  return {
    over: true,
    winner: winner,
    score: winner === 1 ? '1-0' : '0-1',
    kind: kind,
    reason: kind === 'single' ? 'borne off all 15' : kind
  };
}

function pipCount(pos, side) {
  let pips = barOf(pos, side) * 25;
  for (let i = 0; i < 24; i++) {
    const v = pos.b[i] * side;
    if (v > 0) pips += v * (side === 1 ? i + 1 : 24 - i);
  }
  return pips;
}

function posHash(pos) {
  let s = '';
  for (let i = 0; i < 24; i++) s += String.fromCharCode(70 + pos.b[i]);
  return s + '|bar' + pos.barW + ',' + pos.barB + '|off' + pos.offW + ',' + pos.offB;
}

const BackgammonEngine = {
  INIT: BG_INIT,
  BAR: BAR,
  OFF: OFF,
  createPosition: createPosition,
  clonePos: clonePos,
  barOf: barOf,
  offOf: offOf,
  allInHome: allInHome,
  movesForDie: movesForDie,
  applyMove: applyMove,
  expandDice: expandDice,
  legalSequences: legalSequences,
  legalTurns: legalTurns,
  moveToStr: moveToStr,
  parseMoveStr: parseMoveStr,
  resolveMove: resolveMove,
  formatMove: formatMove,
  replay: replay,
  turnBranches: turnBranches,
  gameStatus: gameStatus,
  pipCount: pipCount,
  posHash: posHash
};
if (typeof module !== 'undefined' && module.exports) module.exports = BackgammonEngine;
if (typeof window !== 'undefined') window.BackgammonEngine = BackgammonEngine;
