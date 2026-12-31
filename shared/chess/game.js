import { difficultyOf } from "./difficulty.js";
import { Engine, VAL } from "./engine.js";
import { CASTLE_KING, CASTLE_QUEEN, Move } from "./move.js";

export const MODE_AI = "ai";
export const MODE_PVP = "pvp";
export const MODE_ONLINE = "online";

export const END = {
  NONE: "NONE",
  CHECKMATE: "CHECKMATE",
  STALEMATE: "STALEMATE",
  FIFTY_MOVES: "FIFTY_MOVES",
  REPETITION: "REPETITION",
  MATERIAL: "MATERIAL",
  RESIGN: "RESIGN"
};

export class Game {
  constructor(mode, playerColor, difficulty, startedAt, names = null) {
    this.e = new Engine();
    this.mode = mode;
    this.playerColor = playerColor;
    this.difficulty = difficultyOf(typeof difficulty === "string" ? difficulty : difficulty?.name);
    this.startedAt = startedAt;
    this.names = names;
    this.history = [];
    this.posKeys = [this.e.posKey()];
    this.legal = this.e.legalMoves(this.e.turn);
    this.end = END.NONE;
    this.hintUses = 0;
    this.result = "*";
    this.winner = 0;
  }

  isAi() {
    return this.mode === MODE_AI;
  }

  isOnline() {
    return this.mode === MODE_ONLINE;
  }

  isOver() {
    return this.end !== END.NONE;
  }

  legalMoves() {
    return this.legal;
  }

  lastMove() {
    return this.history.length ? this.history[this.history.length - 1].undo.m : null;
  }

  play(m) {
    const color = this.e.turn;
    let san = this.e.san(m);
    const mover = this.e.board[m.from];
    let rookFrom = -1, rookTo = -1;
    if (m.flag === CASTLE_KING) { rookFrom = color > 0 ? 63 : 7; rookTo = color > 0 ? 61 : 5; }
    if (m.flag === CASTLE_QUEEN) { rookFrom = color > 0 ? 56 : 0; rookTo = color > 0 ? 59 : 3; }
    const undo = this.e.make(m);
    this.legal = this.e.legalMoves(this.e.turn);
    const check = this.e.inCheck(this.e.turn);
    if (check) san += this.legal.length === 0 ? "#" : "+";
    this.history.push({ undo, san });
    this.posKeys.push(this.e.posKey());
    this.detectEnd(check);
    return { move: m, moverPiece: mover, capSq: undo.capSq, capPiece: undo.cap, rookFrom, rookTo, check };
  }

  undoPly() {
    const p = this.history.pop();
    this.posKeys.pop();
    this.e.undo(p.undo);
    this.legal = this.e.legalMoves(this.e.turn);
    this.end = END.NONE;
    this.result = "*";
    this.winner = 0;
  }

  resign(color) {
    this.end = END.RESIGN;
    this.winner = -color;
    this.result = this.winner > 0 ? "1-0" : "0-1";
  }

  detectEnd(check) {
    if (!this.legal.length) this.end = check ? END.CHECKMATE : END.STALEMATE;
    else if (this.e.halfmove >= 100) this.end = END.FIFTY_MOVES;
    else if (this.repeatedThrice()) this.end = END.REPETITION;
    else if (this.e.insufficientMaterial()) this.end = END.MATERIAL;
    if (this.end === END.CHECKMATE) {
      this.winner = -this.e.turn;
      this.result = this.winner > 0 ? "1-0" : "0-1";
    } else if (this.end !== END.NONE) {
      this.result = "1/2-1/2";
    }
  }

  repeatedThrice() {
    const k = this.posKeys[this.posKeys.length - 1];
    let n = 0;
    for (const p of this.posKeys) if (p === k && ++n >= 3) return true;
    return false;
  }

  capturedBy(color) {
    const out = [];
    for (const p of this.history) {
      const c = p.undo.cap;
      if (c !== 0 && (c > 0) !== (color > 0)) out.push(Math.abs(c));
    }
    out.sort((a, b) => b - a);
    return out;
  }

  materialBalance() {
    let s = 0;
    for (const v of this.capturedBy(1)) s += VAL[v];
    for (const v of this.capturedBy(-1)) s -= VAL[v];
    return s;
  }

  endReason() {
    switch (this.end) {
      case END.CHECKMATE: return "将杀";
      case END.STALEMATE: return "逼和（无子可动）";
      case END.FIFTY_MOVES: return "五十步规则";
      case END.REPETITION: return "三次重复局面";
      case END.MATERIAL: return "子力不足";
      case END.RESIGN: return "认输";
      default: return "";
    }
  }

  colorName(color) {
    if (this.names) return color > 0 ? this.names.white : this.names.black;
    if (this.isAi()) return color === this.playerColor ? "你" : "NOVA-9";
    return color > 0 ? "白方" : "黑方";
  }

  toJson() {
    const o = {
      mode: this.mode,
      playerColor: this.playerColor,
      difficulty: this.difficulty.name,
      startedAt: this.startedAt,
      moves: this.history.map((p) => p.undo.m.toJSON()),
      hintUses: this.hintUses
    };
    if (this.names) o.names = this.names;
    if (this.end === END.RESIGN) o.resigned = this.winner;
    return o;
  }

  static fromJson(o) {
    try {
      if (!o || typeof o !== "object") return null;
      const mode = o.mode === MODE_PVP || o.mode === MODE_ONLINE ? o.mode : MODE_AI;
      const g = new Game(mode, o.playerColor === -1 ? -1 : 1, o.difficulty, o.startedAt || Date.now(), o.names || null);
      const ms = o.moves || [];
      for (const a of ms) {
        const want = Move.fromJSON(a);
        const found = g.legal.find((m) => m.same(want));
        if (!found || g.isOver()) return null;
        g.play(found);
      }
      if (o.resigned != null && !g.isOver()) g.resign(-o.resigned);
      g.hintUses = Math.max(0, o.hintUses || 0);
      return g;
    } catch {
      return null;
    }
  }

  static fromMoves(moves, extra = {}) {
    return Game.fromJson({
      mode: extra.mode || MODE_ONLINE,
      playerColor: extra.playerColor || 1,
      difficulty: extra.difficulty || "MEDIUM",
      startedAt: extra.startedAt || Date.now(),
      names: extra.names || null,
      moves,
      resigned: extra.resigned
    });
  }

  dateText() {
    const d = new Date(this.startedAt);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}.${m}.${day}`;
  }

  toPgn() {
    const white = this.names ? this.names.white : this.isAi() ? (this.playerColor === 1 ? "Player" : "NOVA-9") : "White";
    const black = this.names ? this.names.black : this.isAi() ? (this.playerColor === -1 ? "Player" : "NOVA-9") : "Black";
    let sb = `[Event "Kid Arcade Chess"]\n[Site "Kid Arcade"]\n[Date "${this.dateText()}"]\n[Round "-"]\n[White "${white}"]\n[Black "${black}"]\n[Result "${this.result}"]\n\n`;
    let line = "";
    const tokens = [];
    for (let i = 0; i < this.history.length; i++) {
      if (i % 2 === 0) tokens.push(`${i / 2 + 1}.`);
      tokens.push(this.history[i].san);
    }
    tokens.push(this.result);
    for (const t of tokens) {
      if (line.length > 0 && line.length + 1 + t.length > 80) {
        sb += line + "\n";
        line = "";
      }
      if (line.length > 0) line += " ";
      line += t;
    }
    return sb + line + "\n";
  }

  toReadableText() {
    let sb = "国际象棋 · 棋谱记录\n";
    const kind = this.isAi() ? `人机对战 · ${this.difficulty.label}` : this.isOnline() ? "在线对战" : "双人对战";
    sb += `${this.dateText()}  ${kind}\n\n`;
    for (let i = 0; i < this.history.length; i += 2) {
      const w = this.history[i].san;
      const b = i + 1 < this.history.length ? this.history[i + 1].san : "";
      sb += `${(i / 2 + 1 + ".").padEnd(5)}${w.padEnd(10)}${b}`.trim() + "\n";
    }
    let label = "对局未结束";
    if (this.result === "1-0") label = "白方获胜";
    else if (this.result === "0-1") label = "黑方获胜";
    else if (this.result === "1/2-1/2") label = "和棋";
    sb += `\n结果：${label}`;
    if (this.isOver()) sb += `（${this.endReason()}）`;
    return sb + "\n";
  }
}
