import { CASTLE_KING, CASTLE_QUEEN, DOUBLE_PUSH, EN_PASSANT, Move, NORMAL } from "./move.js";

/**
 * Board representation, move generation and alpha-beta search.
 * Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; positive = white, negative = black.
 * Ported from com.neonchess.app.chess.Engine.
 */
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const ALL8 = [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]];
export const VAL = [0, 100, 320, 330, 500, 900, 20000];
export const FILES = "abcdefgh";
const INF = 1_000_000;
const WK = 1, WQ = 2, BK = 4, BQ = 8;

const PST_P = [0,0,0,0,0,0,0,0,50,50,50,50,50,50,50,50,10,10,20,30,30,20,10,10,5,5,10,25,25,10,5,5,0,0,0,20,20,0,0,0,5,-5,-10,0,0,-10,-5,5,5,10,10,-20,-20,10,10,5,0,0,0,0,0,0,0,0];
const PST_N = [-50,-40,-30,-30,-30,-30,-40,-50,-40,-20,0,0,0,0,-20,-40,-30,0,10,15,15,10,0,-30,-30,5,15,20,20,15,5,-30,-30,0,15,20,20,15,0,-30,-30,5,10,15,15,10,5,-30,-40,-20,0,5,5,0,-20,-40,-50,-40,-30,-30,-30,-30,-40,-50];
const PST_B = [-20,-10,-10,-10,-10,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,10,10,5,0,-10,-10,5,5,10,10,5,5,-10,-10,0,10,10,10,10,0,-10,-10,10,10,10,10,10,10,-10,-10,5,0,0,0,0,5,-10,-20,-10,-10,-10,-10,-10,-10,-20];
const PST_R = [0,0,0,0,0,0,0,0,5,10,10,10,10,10,10,5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,0,0,0,5,5,0,0,0];
const PST_Q = [-20,-10,-10,-5,-5,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,5,5,5,0,-10,-5,0,5,5,5,5,0,-5,0,0,5,5,5,5,0,-5,-10,5,5,5,5,5,0,-10,-10,0,5,0,0,0,0,-10,-20,-10,-10,-5,-5,-10,-10,-20];
const PST_K = [-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-20,-30,-30,-40,-40,-30,-30,-20,-10,-20,-20,-20,-20,-20,-20,-10,20,20,0,0,0,0,20,20,20,30,10,0,0,10,30,20];
const PST_KE = [-50,-40,-30,-20,-20,-30,-40,-50,-30,-20,-10,0,0,-10,-20,-30,-30,-10,20,30,30,20,-10,-30,-30,-10,30,40,40,30,-10,-30,-30,-10,30,40,40,30,-10,-30,-30,-10,20,30,30,20,-10,-30,-30,-30,0,0,0,0,-30,-30,-50,-30,-30,-30,-30,-30,-30,-50];
const PSTS = [null, PST_P, PST_N, PST_B, PST_R, PST_Q];

function abs(x) {
  return x > 0 ? x : -x;
}

export class Undo {
  constructor(m, cap, capSq, castling, ep, halfmove) {
    this.m = m;
    this.cap = cap;
    this.capSq = capSq;
    this.castling = castling;
    this.ep = ep;
    this.halfmove = halfmove;
  }
}

export class Engine {
  constructor() {
    this.board = new Array(64).fill(0);
    this.turn = 1;
    this.ep = -1;
    this.halfmove = 0;
    this.castling = WK | WQ | BK | BQ;
    this.reset();
  }

  reset() {
    const back = [4, 2, 3, 5, 6, 3, 2, 4];
    this.board.fill(0);
    for (let f = 0; f < 8; f++) {
      this.board[f] = -back[f];
      this.board[8 + f] = -1;
      this.board[48 + f] = 1;
      this.board[56 + f] = back[f];
    }
    this.turn = 1;
    this.ep = -1;
    this.halfmove = 0;
    this.castling = WK | WQ | BK | BQ;
  }

  copy() {
    const e = new Engine();
    for (let i = 0; i < 64; i++) e.board[i] = this.board[i];
    e.turn = this.turn;
    e.ep = this.ep;
    e.halfmove = this.halfmove;
    e.castling = this.castling;
    return e;
  }

  snapshot() {
    return {
      board: this.board.slice(),
      turn: this.turn,
      ep: this.ep,
      halfmove: this.halfmove,
      castling: this.castling
    };
  }

  loadSnapshot(s) {
    for (let i = 0; i < 64; i++) this.board[i] = s.board[i];
    this.turn = s.turn;
    this.ep = s.ep;
    this.halfmove = s.halfmove;
    this.castling = s.castling;
  }

  isAttacked(sq, by) {
    const r = sq >> 3, f = sq & 7;
    const pr = r + by;
    if (pr >= 0 && pr < 8) {
      if (f > 0 && this.board[pr * 8 + f - 1] === by) return true;
      if (f < 7 && this.board[pr * 8 + f + 1] === by) return true;
    }
    for (const o of KN) {
      const nr = r + o[0], nf = f + o[1];
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8 && this.board[nr * 8 + nf] === by * 2) return true;
    }
    for (const o of KG) {
      const nr = r + o[0], nf = f + o[1];
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8 && this.board[nr * 8 + nf] === by * 6) return true;
    }
    for (let d = 0; d < 8; d++) {
      const diag = d < 4;
      let nr = r + ALL8[d][0], nf = f + ALL8[d][1];
      while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        const p = this.board[nr * 8 + nf];
        if (p !== 0) {
          if (p === by * (diag ? 3 : 4) || p === by * 5) return true;
          break;
        }
        nr += ALL8[d][0];
        nf += ALL8[d][1];
      }
    }
    return false;
  }

  genMoves(color) {
    const moves = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (p === 0 || (p > 0) !== (color > 0)) continue;
      const a = abs(p), r = sq >> 3, f = sq & 7;
      if (a === 1) {
        const dir = color > 0 ? -1 : 1;
        const startR = color > 0 ? 6 : 1, promoR = color > 0 ? 0 : 7;
        const r1 = r + dir;
        if (r1 < 0 || r1 > 7) continue;
        if (this.board[r1 * 8 + f] === 0) {
          if (r1 === promoR) {
            for (let q = 5; q >= 2; q--) moves.push(new Move(sq, r1 * 8 + f, NORMAL, q));
          } else {
            moves.push(new Move(sq, r1 * 8 + f, NORMAL, 0));
            if (r === startR && this.board[(r + 2 * dir) * 8 + f] === 0) {
              moves.push(new Move(sq, (r + 2 * dir) * 8 + f, DOUBLE_PUSH, 0));
            }
          }
        }
        for (let df = -1; df <= 1; df += 2) {
          const nf = f + df;
          if (nf < 0 || nf > 7) continue;
          const to = r1 * 8 + nf, tp = this.board[to];
          if (tp !== 0 && (tp > 0) !== (color > 0)) {
            if (r1 === promoR) {
              for (let q = 5; q >= 2; q--) moves.push(new Move(sq, to, NORMAL, q));
            } else moves.push(new Move(sq, to, NORMAL, 0));
          } else if (to === this.ep && tp === 0) {
            moves.push(new Move(sq, to, EN_PASSANT, 0));
          }
        }
      } else if (a === 2 || a === 6) {
        const offs = a === 2 ? KN : KG;
        for (const o of offs) {
          const nr = r + o[0], nf = f + o[1];
          if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
          const to = nr * 8 + nf, tp = this.board[to];
          if (tp === 0 || (tp > 0) !== (color > 0)) moves.push(new Move(sq, to, NORMAL, 0));
        }
        if (a === 6) this.genCastles(color, moves);
      } else {
        const dirs = a === 3 ? DIAG : a === 4 ? ORTH : ALL8;
        for (const d of dirs) {
          let nr = r + d[0], nf = f + d[1];
          while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
            const to = nr * 8 + nf, tp = this.board[to];
            if (tp === 0) moves.push(new Move(sq, to, NORMAL, 0));
            else {
              if ((tp > 0) !== (color > 0)) moves.push(new Move(sq, to, NORMAL, 0));
              break;
            }
            nr += d[0];
            nf += d[1];
          }
        }
      }
    }
    return moves;
  }

  genCastles(color, moves) {
    if (color > 0) {
      if ((this.castling & WK) !== 0 && this.board[61] === 0 && this.board[62] === 0 && this.board[63] === 4
          && !this.isAttacked(60, -1) && !this.isAttacked(61, -1) && !this.isAttacked(62, -1)) {
        moves.push(new Move(60, 62, CASTLE_KING, 0));
      }
      if ((this.castling & WQ) !== 0 && this.board[57] === 0 && this.board[58] === 0 && this.board[59] === 0 && this.board[56] === 4
          && !this.isAttacked(60, -1) && !this.isAttacked(59, -1) && !this.isAttacked(58, -1)) {
        moves.push(new Move(60, 58, CASTLE_QUEEN, 0));
      }
    } else {
      if ((this.castling & BK) !== 0 && this.board[5] === 0 && this.board[6] === 0 && this.board[7] === -4
          && !this.isAttacked(4, 1) && !this.isAttacked(5, 1) && !this.isAttacked(6, 1)) {
        moves.push(new Move(4, 6, CASTLE_KING, 0));
      }
      if ((this.castling & BQ) !== 0 && this.board[1] === 0 && this.board[2] === 0 && this.board[3] === 0 && this.board[0] === -4
          && !this.isAttacked(4, 1) && !this.isAttacked(3, 1) && !this.isAttacked(2, 1)) {
        moves.push(new Move(4, 2, CASTLE_QUEEN, 0));
      }
    }
  }

  make(m) {
    const p = this.board[m.from];
    const color = p > 0 ? 1 : -1;
    let cap = 0, capSq = -1;
    if (m.flag === EN_PASSANT) {
      capSq = m.to + (color > 0 ? 8 : -8);
      cap = this.board[capSq];
      this.board[capSq] = 0;
    } else if (this.board[m.to] !== 0) {
      cap = this.board[m.to];
      capSq = m.to;
    }
    const u = new Undo(m, cap, capSq, this.castling, this.ep, this.halfmove);
    this.board[m.to] = m.promo !== 0 ? color * m.promo : p;
    this.board[m.from] = 0;
    this.ep = m.flag === DOUBLE_PUSH ? (m.from + m.to) >> 1 : -1;
    if (m.flag === CASTLE_KING) {
      if (color > 0) { this.board[63] = 0; this.board[61] = 4; } else { this.board[7] = 0; this.board[5] = -4; }
    } else if (m.flag === CASTLE_QUEEN) {
      if (color > 0) { this.board[56] = 0; this.board[59] = 4; } else { this.board[0] = 0; this.board[3] = -4; }
    }
    if (p === 6) this.castling &= ~(WK | WQ);
    if (p === -6) this.castling &= ~(BK | BQ);
    if (m.from === 63 || m.to === 63) this.castling &= ~WK;
    if (m.from === 56 || m.to === 56) this.castling &= ~WQ;
    if (m.from === 7 || m.to === 7) this.castling &= ~BK;
    if (m.from === 0 || m.to === 0) this.castling &= ~BQ;
    this.halfmove = (abs(p) === 1 || capSq >= 0) ? 0 : this.halfmove + 1;
    this.turn = -this.turn;
    return u;
  }

  undo(u) {
    const m = u.m;
    this.turn = -this.turn;
    const color = this.turn;
    this.board[m.from] = m.promo !== 0 ? color : this.board[m.to];
    this.board[m.to] = 0;
    if (u.capSq >= 0) this.board[u.capSq] = u.cap;
    if (m.flag === CASTLE_KING) {
      if (color > 0) { this.board[61] = 0; this.board[63] = 4; } else { this.board[5] = 0; this.board[7] = -4; }
    } else if (m.flag === CASTLE_QUEEN) {
      if (color > 0) { this.board[59] = 0; this.board[56] = 4; } else { this.board[3] = 0; this.board[0] = -4; }
    }
    this.castling = u.castling;
    this.ep = u.ep;
    this.halfmove = u.halfmove;
  }

  kingSq(color) {
    const k = 6 * color;
    for (let i = 0; i < 64; i++) if (this.board[i] === k) return i;
    return -1;
  }

  inCheck(color) {
    return this.isAttacked(this.kingSq(color), -color);
  }

  legalMoves(color) {
    const out = [];
    for (const m of this.genMoves(color)) {
      const u = this.make(m);
      if (!this.isAttacked(this.kingSq(color), -color)) out.push(m);
      this.undo(u);
    }
    return out;
  }

  evaluate() {
    let phase = 0;
    for (let i = 0; i < 64; i++) {
      const a = abs(this.board[i]);
      if (a > 1 && a < 6) phase += VAL[a];
    }
    const endgame = phase < 2600;
    let score = 0;
    for (let i = 0; i < 64; i++) {
      const p = this.board[i];
      if (p === 0) continue;
      const a = abs(p);
      const idx = p > 0 ? i : 63 - i;
      const v = VAL[a] + (a === 6 ? (endgame ? PST_KE : PST_K)[idx] : PSTS[a][idx]);
      score += p > 0 ? v : -v;
    }
    return score;
  }

  orderScore(m) {
    let s = 0;
    const t = this.board[m.to];
    if (t !== 0) s = VAL[abs(t)] * 10 - VAL[abs(this.board[m.from])];
    if (m.flag === EN_PASSANT) s += 900;
    if (m.promo !== 0) s += 800;
    return s;
  }

  orderMoves(ms) {
    ms.sort((x, y) => this.orderScore(y) - this.orderScore(x));
  }

  quiesce(alpha, beta) {
    const stand = this.turn * this.evaluate();
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    const ms = this.genMoves(this.turn);
    this.orderMoves(ms);
    for (const m of ms) {
      if (this.board[m.to] === 0 && m.flag !== EN_PASSANT) continue;
      const u = this.make(m);
      if (this.isAttacked(this.kingSq(-this.turn), this.turn)) { this.undo(u); continue; }
      const s = -this.quiesce(-beta, -alpha);
      this.undo(u);
      if (s >= beta) return beta;
      if (s > alpha) alpha = s;
    }
    return alpha;
  }

  negamax(depth, alpha, beta) {
    if (depth <= 0) return this.quiesce(alpha, beta);
    const ms = this.genMoves(this.turn);
    this.orderMoves(ms);
    let best = -INF;
    let any = false;
    for (const m of ms) {
      const u = this.make(m);
      if (this.isAttacked(this.kingSq(-this.turn), this.turn)) { this.undo(u); continue; }
      any = true;
      const s = -this.negamax(depth - 1, -beta, -alpha);
      this.undo(u);
      if (s > best) best = s;
      if (s > alpha) alpha = s;
      if (alpha >= beta) break;
    }
    if (!any) return this.inCheck(this.turn) ? -99000 - depth * 100 : 0;
    return best;
  }

  search(depth, noise, rnd = Math.random) {
    const ms = this.legalMoves(this.turn);
    if (!ms.length) return null;
    this.orderMoves(ms);
    const best = [];
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const m of ms) {
      const u = this.make(m);
      let s = -this.negamax(depth - 1, -INF, INF);
      this.undo(u);
      if (noise > 0) s += (rnd() * 2 - 1) * noise;
      if (s > bestScore) { bestScore = s; best.length = 0; best.push(m); }
      else if (s === bestScore) best.push(m);
    }
    return best[Math.floor(rnd() * best.length)];
  }

  static sqName(sq) {
    return FILES.charAt(sq & 7) + (8 - (sq >> 3));
  }

  san(m) {
    if (m.flag === CASTLE_KING) return "O-O";
    if (m.flag === CASTLE_QUEEN) return "O-O-O";
    const p = abs(this.board[m.from]);
    const isCap = this.board[m.to] !== 0 || m.flag === EN_PASSANT;
    const letters = "  NBRQK";
    let s = "";
    if (p === 1) {
      if (isCap) s += FILES.charAt(m.from & 7) + "x";
    } else {
      s += letters.charAt(p);
      let rival = false, sameFile = false, sameRank = false;
      for (const o of this.legalMoves(this.turn)) {
        if (o.from !== m.from && o.to === m.to && this.board[o.from] === this.board[m.from]) {
          rival = true;
          if ((o.from & 7) === (m.from & 7)) sameFile = true;
          if ((o.from >> 3) === (m.from >> 3)) sameRank = true;
        }
      }
      if (rival) {
        if (!sameFile) s += FILES.charAt(m.from & 7);
        else if (!sameRank) s += String(8 - (m.from >> 3));
        else s += Engine.sqName(m.from);
      }
      if (isCap) s += "x";
    }
    s += Engine.sqName(m.to);
    if (m.promo !== 0) s += "=" + letters.charAt(m.promo);
    return s;
  }

  posKey() {
    let sb = "";
    for (const v of this.board) sb += String.fromCharCode(103 + v);
    return sb + this.turn + this.castling;
  }

  insufficientMaterial() {
    let minors = 0;
    for (const p of this.board) {
      const a = abs(p);
      if (a === 0 || a === 6) continue;
      if (a === 1 || a === 4 || a === 5) return false;
      minors++;
    }
    return minors <= 1;
  }
}
