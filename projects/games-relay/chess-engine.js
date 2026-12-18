/*
 * chess-engine.js -- Shared chess rules engine for Everyday Cool.
 *
 * Extracted from projects/games-room/zenith-chess.html (Zenith Chess)
 * so both clients share one rules source. The constants and functions
 * in the "extracted" section below are verbatim from that page; do not
 * fork the rules here -- fix them in one place and re-share.
 *
 * Board model: Int8Array(64), index 0 = a8, index 63 = h1.
 * Pieces: 1=P 2=N 3=B 4=R 5=Q 6=K, + White / - Black.
 * pos = { b, turn (1 white, -1 black), castling bitmask
 *         (1=WK 2=WQ 4=BK 8=BQ), ep, halfmove, fullmove }
 * move = { from, to, promo?, cap?, epCap?, castle? }
 * generateLegalMoves(pos) with default includeUnderPromo=false
 * generates queen promotions only.
 */
'use strict';

/* =========================================================================
 *  EXTRACTED FROM zenith-chess.html -- VERBATIM
 *  FULL LEGAL CHESS RULES ENGINE (Castling, En Passant, Promotion, Pins, Mate)
 * ========================================================================= */
// Piece codes: 1=P, 2=N, 3=B, 4=R, 5=Q, 6=K  (+ = White, - = Black)
const INIT_BOARD = [
  -4,-2,-3,-5,-6,-3,-2,-4,
  -1,-1,-1,-1,-1,-1,-1,-1,
   0, 0, 0, 0, 0, 0, 0, 0,
   0, 0, 0, 0, 0, 0, 0, 0,
   0, 0, 0, 0, 0, 0, 0, 0,
   0, 0, 0, 0, 0, 0, 0, 0,
   1, 1, 1, 1, 1, 1, 1, 1,
   4, 2, 3, 5, 6, 3, 2, 4
];

const GLYPHS_W = ['', '♙', '♘', '♗', '♖', '♕', '♔'];
const GLYPHS_B = ['', '♟', '♞', '♝', '♜', '♛', '♚'];
const PIECE_NAMES = ['', 'Pawn', 'Knight', 'Bishop', 'Rook', 'Queen', 'King'];
const PIECE_LETTER = ['', '', 'N', 'B', 'R', 'Q', 'K'];

const N_OFF = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const B_DIR = [[-1,-1],[-1,1],[1,-1],[1,1]];
const R_DIR = [[-1,0],[1,0],[0,-1],[0,1]];
const Q_DIR = [...B_DIR, ...R_DIR];

// Castling bitmask: 1=WK, 2=WQ, 4=BK, 8=BQ
function createPosition() {
  return {
    b: new Int8Array(INIT_BOARD),
    turn: 1,
    castling: 15,
    ep: -1,
    halfmove: 0,
    fullmove: 1
  };
}

function clonePos(pos) {
  return {
    b: new Int8Array(pos.b),
    turn: pos.turn,
    castling: pos.castling,
    ep: pos.ep,
    halfmove: pos.halfmove,
    fullmove: pos.fullmove
  };
}

function sqName(sq) {
  return String.fromCharCode(97 + (sq & 7)) + (8 - (sq >> 3));
}

function isSquareAttacked(b, sq, bySide) {
  const r0 = sq >> 3, c0 = sq & 7;
  // Pawns: white pawn attacks upward (from r0+1); black pawn attacks downward (from r0-1)
  const pr = r0 + bySide;
  if (pr >= 0 && pr < 8) {
    if (c0 > 0 && b[pr * 8 + c0 - 1] === bySide) return true;
    if (c0 < 7 && b[pr * 8 + c0 + 1] === bySide) return true;
  }
  for (let i = 0; i < 8; i++) {
    const r = r0 + N_OFF[i][0], c = c0 + N_OFF[i][1];
    if (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === bySide * 2) return true;
  }
  for (let i = 0; i < 8; i++) {
    const r = r0 + Q_DIR[i][0], c = c0 + Q_DIR[i][1];
    if (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === bySide * 6) return true;
  }
  for (let i = 0; i < 4; i++) {
    const dr = B_DIR[i][0], dc = B_DIR[i][1];
    let r = r0 + dr, c = c0 + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = b[r * 8 + c];
      if (p !== 0) { if (p === bySide * 3 || p === bySide * 5) return true; break; }
      r += dr; c += dc;
    }
  }
  for (let i = 0; i < 4; i++) {
    const dr = R_DIR[i][0], dc = R_DIR[i][1];
    let r = r0 + dr, c = c0 + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = b[r * 8 + c];
      if (p !== 0) { if (p === bySide * 4 || p === bySide * 5) return true; break; }
      r += dr; c += dc;
    }
  }
  return false;
}

function findKing(b, side) {
  const k = side * 6;
  for (let i = 0; i < 64; i++) if (b[i] === k) return i;
  return -1;
}

function inCheck(b, side) {
  const k = findKing(b, side);
  return k >= 0 && isSquareAttacked(b, k, -side);
}

function applyMove(pos, m) {
  const np = clonePos(pos);
  const b = np.b;
  const side = pos.turn;
  const piece = b[m.from];
  const tp = Math.abs(piece);
  const cap = b[m.to];

  b[m.from] = 0;
  b[m.to] = m.promo ? side * m.promo : piece;

  // En passant capture removes victim pawn
  if (m.epCap) {
    const capSq = (m.from & 56) + (m.to & 7);
    b[capSq] = 0;
  }

  // Castling rook shift
  if (m.castle === 'K') { b[63] = 0; b[61] = 4; }
  else if (m.castle === 'Q') { b[56] = 0; b[59] = 4; }
  else if (m.castle === 'k') { b[7] = 0; b[5] = -4; }
  else if (m.castle === 'q') { b[0] = 0; b[3] = -4; }

  // Update castling rights
  if (m.from === 60 || m.to === 60) np.castling &= ~3;
  if (m.from === 63 || m.to === 63) np.castling &= ~1;
  if (m.from === 56 || m.to === 56) np.castling &= ~2;
  if (m.from === 4  || m.to === 4 ) np.castling &= ~12;
  if (m.from === 7  || m.to === 7 ) np.castling &= ~4;
  if (m.from === 0  || m.to === 0 ) np.castling &= ~8;

  // Update en passant square
  np.ep = (tp === 1 && Math.abs(m.to - m.from) === 16) ? ((m.from + m.to) >> 1) : -1;

  np.halfmove = (tp === 1 || cap !== 0 || m.epCap) ? 0 : pos.halfmove + 1;
  if (side === -1) np.fullmove = pos.fullmove + 1;
  np.turn = -side;
  return np;
}

function generateLegalMoves(pos, includeUnderPromo = false) {
  const b = pos.b, side = pos.turn;
  const pseudo = [];
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (p * side <= 0) continue;
    const t = Math.abs(p), r0 = i >> 3, c0 = i & 7;

    if (t === 1) {
      const dir = -side, startR = side === 1 ? 6 : 1, promR = side === 1 ? 0 : 7;
      const r1 = r0 + dir;
      if (r1 >= 0 && r1 < 8) {
        const to1 = r1 * 8 + c0;
        if (b[to1] === 0) {
          if (r1 === promR) {
            const prs = includeUnderPromo ? [5, 4, 3, 2] : [5];
            for (const pr of prs) pseudo.push({ from: i, to: to1, promo: pr });
          } else {
            pseudo.push({ from: i, to: to1 });
            if (r0 === startR) {
              const to2 = (r0 + 2 * dir) * 8 + c0;
              if (b[to2] === 0) pseudo.push({ from: i, to: to2 });
            }
          }
        }
        for (const dc of [-1, 1]) {
          const c1 = c0 + dc;
          if (c1 < 0 || c1 > 7) continue;
          const toC = r1 * 8 + c1;
          if (b[toC] * side < 0) {
            if (r1 === promR) {
              const prs = includeUnderPromo ? [5, 4, 3, 2] : [5];
              for (const pr of prs) pseudo.push({ from: i, to: toC, promo: pr, cap: Math.abs(b[toC]) });
            } else {
              pseudo.push({ from: i, to: toC, cap: Math.abs(b[toC]) });
            }
          } else if (toC === pos.ep) {
            pseudo.push({ from: i, to: toC, epCap: true, cap: 1 });
          }
        }
      }
    } else if (t === 2) {
      for (let k = 0; k < 8; k++) {
        const r = r0 + N_OFF[k][0], c = c0 + N_OFF[k][1];
        if (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] * side <= 0) {
          const dst = b[r * 8 + c];
          pseudo.push({ from: i, to: r * 8 + c, cap: dst ? Math.abs(dst) : 0 });
        }
      }
    } else if (t === 6) {
      for (let k = 0; k < 8; k++) {
        const r = r0 + Q_DIR[k][0], c = c0 + Q_DIR[k][1];
        if (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] * side <= 0) {
          const dst = b[r * 8 + c];
          pseudo.push({ from: i, to: r * 8 + c, cap: dst ? Math.abs(dst) : 0 });
        }
      }
      // Castling
      if (side === 1 && i === 60 && !isSquareAttacked(b, 60, -1)) {
        if ((pos.castling & 1) && b[61] === 0 && b[62] === 0 && b[63] === 4 && !isSquareAttacked(b, 61, -1) && !isSquareAttacked(b, 62, -1)) {
          pseudo.push({ from: 60, to: 62, castle: 'K' });
        }
        if ((pos.castling & 2) && b[59] === 0 && b[58] === 0 && b[57] === 0 && b[56] === 4 && !isSquareAttacked(b, 59, -1) && !isSquareAttacked(b, 58, -1)) {
          pseudo.push({ from: 60, to: 58, castle: 'Q' });
        }
      } else if (side === -1 && i === 4 && !isSquareAttacked(b, 4, 1)) {
        if ((pos.castling & 4) && b[5] === 0 && b[6] === 0 && b[7] === -4 && !isSquareAttacked(b, 5, 1) && !isSquareAttacked(b, 6, 1)) {
          pseudo.push({ from: 4, to: 6, castle: 'k' });
        }
        if ((pos.castling & 8) && b[3] === 0 && b[2] === 0 && b[1] === 0 && b[0] === -4 && !isSquareAttacked(b, 3, 1) && !isSquareAttacked(b, 2, 1)) {
          pseudo.push({ from: 4, to: 2, castle: 'q' });
        }
      }
    } else {
      const dirs = t === 3 ? B_DIR : t === 4 ? R_DIR : Q_DIR;
      for (let k = 0; k < dirs.length; k++) {
        const dr = dirs[k][0], dc = dirs[k][1];
        let r = r0 + dr, c = c0 + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const dst = b[r * 8 + c];
          if (dst * side > 0) break;
          pseudo.push({ from: i, to: r * 8 + c, cap: dst ? Math.abs(dst) : 0 });
          if (dst !== 0) break;
          r += dr; c += dc;
        }
      }
    }
  }

  const legal = [];
  for (let i = 0; i < pseudo.length; i++) {
    const m = pseudo[i];
    const np = applyMove(pos, m);
    if (!inCheck(np.b, side)) legal.push(m);
  }
  return legal;
}

function posHash(pos) {
  let s = pos.turn > 0 ? 'w:' : 'b:';
  for (let i = 0; i < 64; i++) s += String.fromCharCode(70 + pos.b[i]);
  return s + ':' + pos.castling;
}

function isInsufficientMaterial(b) {
  let minor = 0;
  for (let i = 0; i < 64; i++) {
    const t = Math.abs(b[i]);
    if (t === 1 || t === 4 || t === 5) return false;
    if (t === 2 || t === 3) minor++;
  }
  return minor <= 1;
}

function formatMove(pos, m, nextPos, nextLegal) {
  if (m.castle === 'K' || m.castle === 'k') return 'O-O';
  if (m.castle === 'Q' || m.castle === 'q') return 'O-O-O';
  const t = Math.abs(pos.b[m.from]);
  const cap = m.cap ? 'x' : '-';
  const promo = m.promo ? '=' + PIECE_LETTER[m.promo] : '';
  const chk = inCheck(nextPos.b, nextPos.turn) ? (nextLegal.length === 0 ? '#' : '+') : '';
  return PIECE_LETTER[t] + sqName(m.from) + cap + sqName(m.to) + promo + chk;
}

/* =========================================================================
 *  NEW SHARED HELPERS (Games Relay) -- coordinate moves + game status
 * ========================================================================= */
function sqIndex(name) {
  if (typeof name !== 'string' || name.length !== 2) return -1;
  const file = name.charCodeAt(0) - 97;
  const rank = name.charCodeAt(1) - 49;
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return -1;
  return (7 - rank) * 8 + file;
}

function moveToCoord(m) {
  let s = sqName(m.from) + sqName(m.to);
  if (m.promo) s += 'qrbn'[[5, 4, 3, 2].indexOf(m.promo)];
  return s;
}

function findLegalMove(pos, coord) {
  if (typeof coord !== 'string') return null;
  const c = coord.toLowerCase();
  if (c.length !== 4 && c.length !== 5) return null;
  const legal = generateLegalMoves(pos);
  for (let i = 0; i < legal.length; i++) {
    if (moveToCoord(legal[i]) === c) return legal[i];
  }
  return null;
}

function applyCoord(pos, coord) {
  const move = findLegalMove(pos, coord);
  if (move === null) return null;
  return { pos: applyMove(pos, move), move: move };
}

function gameStatus(pos) {
  const legal = generateLegalMoves(pos);
  const check = inCheck(pos.b, pos.turn);
  if (legal.length === 0) {
    if (check) {
      return { legal: legal, over: true, result: pos.turn === 1 ? '0-1' : '1-0', reason: 'checkmate', check: check };
    }
    return { legal: legal, over: true, result: '1/2-1/2', reason: 'stalemate', check: check };
  }
  if (isInsufficientMaterial(pos.b)) {
    return { legal: legal, over: true, result: '1/2-1/2', reason: 'insufficient material', check: check };
  }
  if (pos.halfmove >= 100) {
    return { legal: legal, over: true, result: '1/2-1/2', reason: 'fifty-move rule', check: check };
  }
  return { legal: legal, over: false, result: null, reason: null, check: check };
}

const ChessEngine = {
  INIT_BOARD: INIT_BOARD,
  GLYPHS_W: GLYPHS_W,
  GLYPHS_B: GLYPHS_B,
  PIECE_NAMES: PIECE_NAMES,
  PIECE_LETTER: PIECE_LETTER,
  N_OFF: N_OFF,
  B_DIR: B_DIR,
  R_DIR: R_DIR,
  Q_DIR: Q_DIR,
  createPosition: createPosition,
  clonePos: clonePos,
  sqName: sqName,
  sqIndex: sqIndex,
  isSquareAttacked: isSquareAttacked,
  findKing: findKing,
  inCheck: inCheck,
  applyMove: applyMove,
  generateLegalMoves: generateLegalMoves,
  posHash: posHash,
  isInsufficientMaterial: isInsufficientMaterial,
  formatMove: formatMove,
  moveToCoord: moveToCoord,
  findLegalMove: findLegalMove,
  applyCoord: applyCoord,
  gameStatus: gameStatus
};
if (typeof module !== 'undefined' && module.exports) module.exports = ChessEngine;
if (typeof window !== 'undefined') window.ChessEngine = ChessEngine;
