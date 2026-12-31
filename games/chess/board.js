import { pieceImage, preloadPieces } from "./pieces.js";
import { burstAt, celebrateWin } from "../../shared/fx/celebrate.js";

const SLIDE_MS = 230;
const DIE_MS = 340;
const PROMO_MS = 480;
const RING_MS = 460;
const CALLOUT_MS = 950;
const CAP_LABELS = ["", "吃兵 +1", "吃马 +3", "吃象 +3", "吃车 +5", "吃后 +9", ""];

export const BOARD_THEMES = {
  forest: { id: "forest", name: "森林绿", light: ["#f7ecd6", "#ecdcc0"], dark: ["#6fa278", "#5c8d66"], coordLight: "#4b7b55", coordDark: "#f7ecd6", border: "#7d5a3c" },
  wood: { id: "wood", name: "阳光木", light: ["#fbf0da", "#efd9b4"], dark: ["#c78f58", "#b07742"], coordLight: "#8a5324", coordDark: "#fbf0da", border: "#6b4423" },
  ocean: { id: "ocean", name: "海洋蓝", light: ["#f0f9ff", "#dbeafe"], dark: ["#60a5fa", "#3b82f6"], coordLight: "#1d4ed8", coordDark: "#f0f9ff", border: "#1e40af" },
  berry: { id: "berry", name: "糖果紫", light: ["#fdf2f8", "#fce7f3"], dark: ["#a78bfa", "#8b5cf6"], coordLight: "#6d28d9", coordDark: "#fdf2f8", border: "#5b21b6" }
};

function overshoot(t) {
  const x = t - 1;
  return x * x * (2.1 * x + 1.1) + 1;
}

export class ChessBoard {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.game = null;
    this.flipped = false;
    this.interactive = true;
    this.showHints = true;
    this.showCoords = true;
    this.theme = BOARD_THEMES.forest;
    this.selected = -1;
    this.hint = null;
    this.lastFrom = -1;
    this.lastTo = -1;
    this.listener = null;
    this.slides = [];
    this.dying = [];
    this.parts = [];
    this.rings = [];
    this.callouts = [];
    this.promoPopSq = -1;
    this.promoPopStart = 0;
    this.shakeStart = -1;
    this.lastFrame = 0;
    this.downSq = -1;
    this.downWasSelected = false;
    this.dragging = false;
    this.downX = 0;
    this.downY = 0;
    this.dragX = 0;
    this.dragY = 0;
    this.dragTouch = false;
    this.raf = 0;
    this.ac = new AbortController();
    preloadPieces(() => this.draw());
    this.onWinResize = () => this.resize();
    this.bind();
    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement);
  }

  destroy() {
    this.ac.abort();
    this.ro?.disconnect();
    window.removeEventListener("resize", this.onWinResize);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  setTheme(id) {
    this.theme = BOARD_THEMES[id] || BOARD_THEMES.forest;
    this.canvas.style.borderColor = this.theme.border;
    this.draw();
  }

  setListener(listener) {
    this.listener = listener;
  }

  setGame(game) {
    this.game = game;
    this.selected = -1;
    this.hint = null;
    this.slides = [];
    this.dying = [];
    this.syncLast();
    this.draw();
    this.ensureLoop();
  }

  setFlipped(flipped) {
    this.flipped = flipped;
    this.selected = -1;
    this.draw();
  }

  setInteractive(on) {
    this.interactive = on;
    if (!on) this.selected = -1;
    this.draw();
  }

  setShowHints(on) {
    this.showHints = on;
    this.draw();
  }

  setShowCoords(on) {
    this.showCoords = on;
    this.draw();
  }

  setHint(move) {
    this.hint = move;
    this.draw();
    this.ensureLoop();
  }

  clearSelection() {
    this.selected = -1;
    this.draw();
  }

  refresh() {
    this.slides = [];
    this.dying = [];
    this.selected = -1;
    this.hint = null;
    this.syncLast();
    this.draw();
    this.ensureLoop();
  }

  animate(fx, slide = true) {
    const now = performance.now();
    this.slides = [];
    if (slide) {
      this.slides.push({ piece: fx.moverPiece, from: fx.move.from, to: fx.move.to, start: now });
    }
    if (fx.rookFrom >= 0) {
      this.slides.push({
        piece: fx.moverPiece > 0 ? 4 : -4,
        from: fx.rookFrom,
        to: fx.rookTo,
        start: now
      });
      this.addRing(fx.move.to, "#2563eb", now);
      this.addCallout(fx.move.to, "王车易位！", "#2563eb", now);
    }
    if (fx.capSq >= 0) {
      this.dying.push({ piece: fx.capPiece, sq: fx.capSq, start: now });
      const pal = fx.capPiece > 0
        ? ["#fffdf8", "#fde68a", "#fb923c"]
        : ["#334155", "#60a5fa", "#f472b6"];
      const capType = Math.abs(fx.capPiece || 0);
      this.burst(fx.capSq, pal, capType >= 4 ? 32 : 22, capType >= 4 ? 6.2 : 5.0);
      this.addRing(fx.capSq, capType >= 4 ? "#f97316" : "#facc15", now);
      if (CAP_LABELS[capType]) {
        this.addCallout(fx.capSq, CAP_LABELS[capType], capType >= 4 ? "#ea580c" : "#b45309", now);
      }
      if (capType >= 4) {
        const rect = this.canvas.getBoundingClientRect();
        const sx = (rect.left + this.canvas.clientLeft + this.sqX(fx.capSq) + this.sq / 2) / window.innerWidth;
        const sy = (rect.top + this.canvas.clientTop + this.sqY(fx.capSq) + this.sq / 2) / window.innerHeight;
        burstAt(sx, sy, capType === 5 ? 26 : 16);
      }
    }
    if (fx.move.promo) {
      this.promoPopSq = fx.move.to;
      this.promoPopStart = now + (slide ? SLIDE_MS : 0);
      this.addRing(fx.move.to, "#a855f7", now);
      this.addCallout(fx.move.to, "升变！", "#7e22ce", now);
    }
    if (fx.check && this.game) {
      const kSq = this.game.e.kingSq(this.game.e.turn);
      if (kSq >= 0) {
        this.addRing(kSq, "#ef4444", now);
        this.addCallout(kSq, "将军！", "#dc2626", now);
      }
    }
    this.selected = -1;
    this.hint = null;
    this.syncLast();
    this.ensureLoop();
  }

  addRing(sq, color, start = performance.now()) {
    this.rings.push({ sq, color, start });
  }

  addCallout(sq, text, color, start = performance.now()) {
    this.callouts.push({ sq, text, color, start });
  }

  burst(sq, palette, count, power) {
    const cx = this.sqX(sq) + this.sq / 2;
    const cy = this.sqY(sq) + this.sq / 2;
    const k = Math.max(0.6, (this.sq || 60) / 60);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (Math.random() * power + 1) * k;
      this.parts.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.8 * k,
        g: 0.22 * k,
        life: 1,
        dec: 0.022 + Math.random() * 0.02,
        size: (2.2 + Math.random() * 3.2) * k,
        color: palette[Math.floor(Math.random() * palette.length)]
      });
    }
    this.ensureLoop();
  }

  confetti() {
    celebrateWin();
    const cols = ["#2563eb", "#22c55e", "#facc15", "#fb7185", "#f97316", "#a855f7"];
    const w = this.size || 480;
    const k = Math.max(0.6, (this.sq || 60) / 60);
    for (let i = 0; i < 48; i++) {
      this.parts.push({
        x: Math.random() * w,
        y: -10 - Math.random() * 50,
        vx: (Math.random() - 0.5) * 2.4 * k,
        vy: (1.2 + Math.random() * 2.4) * k,
        g: 0.06 * k,
        life: 1,
        dec: 0.0045 + Math.random() * 0.004,
        size: (2.8 + Math.random() * 3.6) * k,
        color: cols[Math.floor(Math.random() * cols.length)]
      });
    }
    this.ensureLoop();
  }

  shake() {
    this.shakeStart = performance.now();
    this.ensureLoop();
  }

  syncLast() {
    const last = this.game?.lastMove();
    this.lastFrom = last ? last.from : -1;
    this.lastTo = last ? last.to : -1;
  }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const cs = getComputedStyle(this.canvas);
    const extra = box.width < 520 ? 5 : box.width < 840 ? 8 : 14;
    const padX = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0) + extra;
    const padY = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0) + extra;
    const size = Math.floor(Math.min(box.width - padX, box.height - padY));
    if (size < 8) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
    this.canvas.width = Math.floor(size * dpr);
    this.canvas.height = Math.floor(size * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.size = size;
    this.sq = size / 8;
    this.draw();
  }

  disp(s) {
    return this.flipped ? 63 - s : s;
  }

  sqX(s) {
    return (this.disp(s) & 7) * this.sq;
  }

  sqY(s) {
    return (this.disp(s) >> 3) * this.sq;
  }

  squareAt(x, y) {
    const c = Math.floor(x / this.sq);
    const r = Math.floor(y / this.sq);
    if (c < 0 || c > 7 || r < 0 || r > 7) return -1;
    return this.disp(r * 8 + c);
  }

  localPoint(ev) {
    const rect = this.canvas.getBoundingClientRect();
    const cw = this.canvas.clientWidth || this.size;
    const ch = this.canvas.clientHeight || this.size;
    const x = (ev.clientX - rect.left - this.canvas.clientLeft) * (this.size / cw);
    const y = (ev.clientY - rect.top - this.canvas.clientTop) * (this.size / ch);
    return { x, y };
  }

  bind() {
    const { signal } = this.ac;
    this.canvas.addEventListener("pointerdown", (ev) => this.onDown(ev), { signal });
    this.canvas.addEventListener("pointermove", (ev) => this.onMove(ev), { signal });
    this.canvas.addEventListener("pointerup", (ev) => this.onUp(ev), { signal });
    this.canvas.addEventListener("pointercancel", () => this.onCancel(), { signal });
    window.addEventListener("resize", this.onWinResize);
  }

  canControl(sq) {
    if (!this.game || !this.interactive || this.game.isOver()) return false;
    const p = this.game.e.board[sq];
    if (!p) return false;
    if (this.game.isAi() || this.game.isOnline()) {
      return (p > 0) === (this.game.playerColor > 0) && this.game.e.turn === this.game.playerColor;
    }
    return (p > 0) === (this.game.e.turn > 0);
  }

  candidatesFrom(from, to) {
    return this.game.legalMoves().filter((m) => m.from === from && m.to === to);
  }

  onDown(ev) {
    if (!this.game || !this.interactive) return;
    this.canvas.setPointerCapture(ev.pointerId);
    const { x, y } = this.localPoint(ev);
    const sq = this.squareAt(x, y);
    this.downSq = sq;
    this.downWasSelected = sq >= 0 && sq === this.selected;
    this.dragging = false;
    this.dragTouch = ev.pointerType === "touch";
    this.downX = x;
    this.downY = y;
    this.dragX = x;
    this.dragY = y;
    if (sq < 0) return;
    if (this.selected >= 0) {
      const cands = this.candidatesFrom(this.selected, sq);
      if (cands.length) {
        this.listener?.onMove(cands, false);
        this.downSq = -1;
        return;
      }
    }
    if (this.canControl(sq)) {
      if (this.selected !== sq) {
        this.selected = sq;
        this.hint = null;
        this.listener?.onSelect();
      }
      this.draw();
    } else if (this.selected >= 0) {
      this.selected = -1;
      this.draw();
    }
  }

  onMove(ev) {
    if (this.downSq < 0 || !this.canControl(this.downSq)) return;
    const { x, y } = this.localPoint(ev);
    this.dragX = x;
    this.dragY = y;
    if (!this.dragging && Math.hypot(x - this.downX, y - this.downY) > 7) {
      this.dragging = true;
      this.selected = this.downSq;
    }
    if (this.dragging) this.draw();
  }

  onUp(ev) {
    if (this.downSq < 0) return;
    const from = this.downSq;
    const dragged = this.dragging;
    const wasSel = this.downWasSelected;
    this.downSq = -1;
    this.dragging = false;
    this.downWasSelected = false;
    const { x, y } = this.localPoint(ev);
    const to = this.squareAt(x, y);
    if (!dragged) {
      if (wasSel && to === from) this.selected = -1;
      this.draw();
      return;
    }
    const cands = to >= 0 ? this.candidatesFrom(from, to) : [];
    if (cands.length) this.listener?.onMove(cands, true);
    else this.draw();
  }

  onCancel() {
    this.downSq = -1;
    this.dragging = false;
    this.downWasSelected = false;
    this.draw();
  }

  needsAnimation(now) {
    if (this.slides.some((s) => now - s.start < SLIDE_MS)) return true;
    if (this.dying.some((d) => now - d.start < DIE_MS)) return true;
    if (this.rings.some((r) => now - r.start < RING_MS)) return true;
    if (this.callouts.some((c) => now - c.start < CALLOUT_MS)) return true;
    if (this.parts.length > 0) return true;
    if (this.promoPopSq >= 0) return true;
    if (this.shakeStart >= 0 && now - this.shakeStart < 450) return true;
    if (this.hint) return true;
    if (this.game && !this.game.isOver() && this.game.e.inCheck(this.game.e.turn)) return true;
    return false;
  }

  ensureLoop() {
    if (this.raf) return;
    const tick = () => {
      this.raf = 0;
      const now = performance.now();
      this.draw(now);
      if (this.needsAnimation(now)) {
        this.raf = requestAnimationFrame(tick);
      } else {
        this.lastFrame = 0;
      }
    };
    this.raf = requestAnimationFrame(tick);
  }

  draw(now = performance.now()) {
    if (!this.size) return;
    const ctx = this.ctx;
    const sq = this.sq;
    ctx.clearRect(0, 0, this.size, this.size);
    if (!this.game) return;

    ctx.save();
    if (this.shakeStart >= 0) {
      const t = (now - this.shakeStart) / 450;
      if (t >= 1) this.shakeStart = -1;
      else {
        const amp = sq * 0.11 * (1 - t);
        ctx.translate(Math.sin(t * 38) * amp, Math.cos(t * 31) * amp * 0.45);
      }
    }

    const checkSq = !this.game.isOver() && this.game.e.inCheck(this.game.e.turn)
      ? this.game.e.kingSq(this.game.e.turn)
      : -1;
    const legal = this.selected >= 0 ? this.game.legalMoves().filter((m) => m.from === this.selected) : [];

    // 1. Board squares
    for (let s = 0; s < 64; s++) {
      const x = this.sqX(s);
      const y = this.sqY(s);
      const light = ((s >> 3) + (s & 7)) % 2 === 0;
      const grad = ctx.createLinearGradient(x, y, x + sq, y + sq);
      if (light) {
        grad.addColorStop(0, this.theme.light[0]);
        grad.addColorStop(1, this.theme.light[1]);
      } else {
        grad.addColorStop(0, this.theme.dark[0]);
        grad.addColorStop(1, this.theme.dark[1]);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, sq + 0.5, sq + 0.5);

      if (s === this.lastFrom || s === this.lastTo) {
        ctx.fillStyle = "rgba(250, 204, 21, 0.36)";
        ctx.fillRect(x, y, sq, sq);
        ctx.strokeStyle = "rgba(217, 119, 6, 0.55)";
        ctx.lineWidth = Math.max(1.5, sq * 0.04);
        ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, sq - ctx.lineWidth, sq - ctx.lineWidth);
      }
      if (s === this.selected) {
        ctx.fillStyle = "rgba(37, 99, 235, 0.28)";
        ctx.fillRect(x, y, sq, sq);
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = Math.max(2, sq * 0.055);
        ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, sq - ctx.lineWidth, sq - ctx.lineWidth);
      }
      if (s === checkSq) {
        const pulse = 0.55 + 0.45 * Math.sin(now / 170);
        const rad = ctx.createRadialGradient(x + sq / 2, y + sq / 2, sq * 0.08, x + sq / 2, y + sq / 2, sq * 0.65);
        rad.addColorStop(0, `rgba(239, 68, 68, ${0.62 * pulse})`);
        rad.addColorStop(1, `rgba(220, 38, 38, ${0.18 * pulse})`);
        ctx.fillStyle = rad;
        ctx.fillRect(x, y, sq, sq);
        ctx.strokeStyle = `rgba(220, 38, 38, ${0.9 * pulse})`;
        ctx.lineWidth = Math.max(2, sq * 0.055);
        ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, sq - ctx.lineWidth, sq - ctx.lineWidth);
      }
    }

    // 2. Coordinates (matching opposite square color for crisp legibility)
    if (this.showCoords) {
      const fontSize = Math.max(10, Math.round(sq * 0.175));
      ctx.font = `800 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      for (let i = 0; i < 8; i++) {
        // Rank along left edge (top-left of each left-column square)
        const rankSq = this.disp(i * 8);
        const rankLight = ((rankSq >> 3) + (rankSq & 7)) % 2 === 0;
        ctx.fillStyle = rankLight ? this.theme.coordLight : this.theme.coordDark;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(String(8 - (rankSq >> 3)), Math.max(3, sq * 0.06), i * sq + Math.max(3, sq * 0.06));

        // File along bottom edge (bottom-right of each bottom-row square)
        const fileSq = this.disp(56 + i);
        const fileLight = ((fileSq >> 3) + (fileSq & 7)) % 2 === 0;
        ctx.fillStyle = fileLight ? this.theme.coordLight : this.theme.coordDark;
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText("abcdefgh"[fileSq & 7], (i + 1) * sq - Math.max(3, sq * 0.06), this.size - Math.max(2, sq * 0.05));
      }
    }

    // 3. Legal move markers
    if (this.showHints && legal.length) {
      for (const m of legal) {
        const cx = this.sqX(m.to) + sq / 2;
        const cy = this.sqY(m.to) + sq / 2;
        const cap = this.game.e.board[m.to] !== 0 || m.flag === 2;
        ctx.beginPath();
        if (cap) {
          ctx.strokeStyle = "rgba(225, 29, 72, 0.82)";
          ctx.lineWidth = Math.max(3, sq * 0.075);
          ctx.arc(cx, cy, sq * 0.41, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = "rgba(31, 36, 48, 0.28)";
          ctx.arc(cx, cy, sq * 0.145, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 4. Dying (captured) pieces
    this.dying = this.dying.filter((d) => now - d.start < DIE_MS);
    for (const d of this.dying) {
      const t = Math.min(1, (now - d.start) / DIE_MS);
      this.drawPiece(
        d.piece,
        this.sqX(d.sq) + sq / 2,
        this.sqY(d.sq) + sq / 2,
        1 - t * 0.85,
        t * 2.4,
        1 - t
      );
    }

    // 5. Static pieces
    this.slides = this.slides.filter((s) => now - s.start < SLIDE_MS);
    const hide = new Set(this.slides.map((s) => s.to));
    for (let s = 0; s < 64; s++) {
      const p = this.game.e.board[s];
      if (!p || hide.has(s) || (this.dragging && s === this.downSq)) continue;
      let scale = 1;
      if (s === this.promoPopSq) {
        const t = (now - this.promoPopStart) / PROMO_MS;
        if (t < 0) continue;
        if (t < 1) {
          scale = t < 0.6 ? 0.35 + 0.9 * (t / 0.6) : 1.25 - 0.25 * ((t - 0.6) / 0.4);
        } else {
          this.promoPopSq = -1;
        }
      }
      this.drawPiece(p, this.sqX(s) + sq / 2, this.sqY(s) + sq / 2, scale, 0, 1, s === this.selected);
    }

    // 6. Sliding pieces
    for (const sl of this.slides) {
      const t = Math.min(1, (now - sl.start) / SLIDE_MS);
      const e = overshoot(t);
      const x = this.sqX(sl.from) + (this.sqX(sl.to) - this.sqX(sl.from)) * e + sq / 2;
      const y = this.sqY(sl.from) + (this.sqY(sl.to) - this.sqY(sl.from)) * e + sq / 2;
      this.drawPiece(sl.piece, x, y, 1.03);
    }

    // 7. Hint arrow (drawn above pieces so it is unmistakable)
    if (this.hint) {
      this.drawHintArrow(ctx, now);
    }

    // 8. Dragged piece lifted above finger on touchscreens
    if (this.dragging && this.downSq >= 0 && this.game.e.board[this.downSq]) {
      const liftY = this.dragTouch ? sq * 0.42 : sq * 0.1;
      this.drawPiece(this.game.e.board[this.downSq], this.dragX, this.dragY - liftY, this.dragTouch ? 1.24 : 1.16, 0, 1, true);
    }

    // 9. Shockwave rings, particles, and floating callouts
    this.drawRings(ctx, now);
    this.drawParticles(ctx, now);
    this.drawCallouts(ctx, now);

    ctx.restore();
    this.lastFrame = now;
  }

  drawRings(ctx, now) {
    if (!this.rings.length) return;
    const sq = this.sq;
    const alive = [];
    for (const r of this.rings) {
      const t = (now - r.start) / RING_MS;
      if (t >= 1) continue;
      alive.push(r);
      const cx = this.sqX(r.sq) + sq / 2;
      const cy = this.sqY(r.sq) + sq / 2;
      const radius = sq * (0.26 + 0.62 * (1 - (1 - t) * (1 - t)));
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(2, sq * 0.09 * (1 - t * 0.6));
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    this.rings = alive;
  }

  drawCallouts(ctx, now) {
    if (!this.callouts.length) return;
    const sq = this.sq;
    const alive = [];
    for (const c of this.callouts) {
      const t = (now - c.start) / CALLOUT_MS;
      if (t >= 1) continue;
      alive.push(c);
      const cx = Math.max(sq * 0.9, Math.min(this.size - sq * 0.9, this.sqX(c.sq) + sq / 2));
      const cy = Math.max(sq * 0.45, this.sqY(c.sq) + sq * 0.2 - t * sq * 0.58);
      const alpha = t < 0.72 ? 1 : Math.max(0, (1 - t) / 0.28);
      const fontSize = Math.max(12, Math.round(sq * 0.26));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const tw = ctx.measureText(c.text).width;
      const pw = tw + 14;
      const ph = fontSize + 8;
      ctx.fillStyle = "rgba(255, 253, 248, 0.95)";
      ctx.strokeStyle = "#1f2430";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, cx, cy + 0.5);
      ctx.restore();
    }
    this.callouts = alive;
  }

  drawHintArrow(ctx, now) {
    const sq = this.sq;
    const x1 = this.sqX(this.hint.from) + sq / 2;
    const y1 = this.sqY(this.hint.from) + sq / 2;
    const x2 = this.sqX(this.hint.to) + sq / 2;
    const y2 = this.sqY(this.hint.to) + sq / 2;
    const pulse = 0.72 + 0.28 * Math.sin(now / 210);
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const head = sq * 0.42;
    const ex = x2 - Math.cos(ang) * head * 0.72;
    const ey = y2 - Math.sin(ang) * head * 0.72;

    ctx.save();
    ctx.globalAlpha = pulse;

    // Origin ring
    ctx.beginPath();
    ctx.arc(x1, y1, sq * 0.4, 0, Math.PI * 2);
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = Math.max(3, sq * 0.08);
    ctx.stroke();

    // Shaft with crisp dark outline + bright amber core
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = "rgba(31, 36, 48, 0.7)";
    ctx.lineWidth = sq * 0.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = sq * 0.14;
    ctx.stroke();

    // Arrowhead
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - Math.cos(ang - 0.52) * head, y2 - Math.sin(ang - 0.52) * head);
    ctx.lineTo(x2 - Math.cos(ang + 0.52) * head, y2 - Math.sin(ang + 0.52) * head);
    ctx.closePath();
    ctx.fillStyle = "#f59e0b";
    ctx.fill();
    ctx.strokeStyle = "rgba(31, 36, 48, 0.75)";
    ctx.lineWidth = Math.max(1.5, sq * 0.032);
    ctx.stroke();

    ctx.restore();
  }

  drawPiece(piece, x, y, scale = 1, rot = 0, alpha = 1, lifted = false) {
    if (scale <= 0.02 || alpha <= 0) return;
    const ctx = this.ctx;
    const img = pieceImage(piece);
    const size = this.sq * 0.88 * scale;

    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.globalAlpha = alpha;

    // Grounded contact shadow under piece
    ctx.beginPath();
    ctx.ellipse(0, size * (lifted ? 0.44 : 0.36), size * 0.32, size * 0.1, 0, 0, Math.PI * 2);
    ctx.fillStyle = lifted ? "rgba(15, 23, 42, 0.28)" : "rgba(15, 23, 42, 0.2)";
    ctx.fill();

    if (img) {
      ctx.drawImage(img, -size / 2, -size / 2 - (lifted ? size * 0.05 : 0), size, size);
    }
    ctx.restore();
  }

  drawParticles(ctx, now) {
    if (!this.parts.length) return;
    const step = this.lastFrame ? Math.min(2.5, (now - this.lastFrame) / 16.67) : 1;
    const next = [];
    for (const p of this.parts) {
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vy += p.g * step;
      p.life -= p.dec * step;
      if (p.life <= 0) continue;
      next.push(p);
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, p.size * Math.max(p.life, 0.25)), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    this.parts = next;
  }
}
