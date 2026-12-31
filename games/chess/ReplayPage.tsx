import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RefreshCw,
  ScrollText,
  SkipBack,
  SkipForward
} from "lucide-react";
import { Game } from "../../shared/chess/game.js";
import { chessSfx, unlockAudio } from "../../shared/fx/audio.js";
import { ChessBoard } from "./board.js";
import BoardView from "./BoardView";
import PlayerBar from "./PlayerBar";
import MovesDrawer from "./MovesDrawer";

const AUTO_STEP_MS = 900;

type Prefs = {
  sound: boolean;
  coords: boolean;
  theme: string;
};

type Props = {
  record: any;
  prefs: Prefs;
  onBack: () => void;
  onDownload: (name: string, text: string) => void;
};

export default function ReplayPage({ record, prefs, onBack, onDownload }: Props) {
  const fullGame = useMemo(() => Game.fromJson(record), [record]);
  const moves = useMemo(() => (fullGame ? fullGame.history.map((p: any) => p.undo.m) : []), [fullGame]);
  const total = moves.length;

  const boardRef = useRef<ChessBoard | null>(null);
  const viewRef = useRef<any>(null);
  if (!viewRef.current && fullGame) {
    viewRef.current = new Game(fullGame.mode, fullGame.playerColor, fullGame.difficulty, fullGame.startedAt, fullGame.names);
  }

  const [ply, setPly] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [flipped, setFlipped] = useState(() => !!(fullGame && (fullGame.isAi() || fullGame.isOnline()) && fullGame.playerColor === -1));
  const [showMoves, setShowMoves] = useState(false);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  const attachBoard = useCallback((board?: ChessBoard) => {
    const b = board || boardRef.current;
    const v = viewRef.current;
    if (!b || !v) return;
    b.setInteractive(false);
    b.setShowHints(false);
    b.setShowCoords(prefs.coords);
    b.setTheme(prefs.theme || "forest");
    b.setFlipped(flipped);
    b.setGame(v);
  }, [flipped, prefs.coords, prefs.theme]);

  useEffect(() => {
    boardRef.current?.setFlipped(flipped);
  }, [flipped]);

  const jump = useCallback((target: number) => {
    const v = viewRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(total, target));
    while (v.history.length > clamped) v.undoPly();
    while (v.history.length < clamped) v.play(moves[v.history.length]);
    boardRef.current?.refresh();
    setPly(v.history.length);
  }, [moves, total]);

  const forward = useCallback((withSound = true) => {
    const v = viewRef.current;
    if (!v || v.history.length >= total) return false;
    const fx = v.play(moves[v.history.length]);
    boardRef.current?.animate(fx, true);
    if (withSound && prefs.sound) {
      if (fx.capSq >= 0) chessSfx.capture(true);
      else chessSfx.move(true);
      if (v.e.inCheck(v.e.turn)) chessSfx.check(true);
    }
    setPly(v.history.length);
    return v.history.length < total;
  }, [moves, prefs.sound, total]);

  const back = useCallback(() => {
    const v = viewRef.current;
    if (!v || !v.history.length) return;
    v.undoPly();
    boardRef.current?.refresh();
    if (prefs.sound) chessSfx.move(true);
    setPly(v.history.length);
  }, [prefs.sound]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      const more = forward(true);
      if (!more) setPlaying(false);
    }, ply === 0 ? 300 : AUTO_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, ply, forward]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        setPlaying(false);
        back();
      } else if (ev.key === "ArrowRight") {
        ev.preventDefault();
        setPlaying(false);
        unlockAudio();
        forward(true);
      } else if (ev.key === " ") {
        ev.preventDefault();
        unlockAudio();
        setPlaying((p) => {
          if (!p && viewRef.current?.history.length >= total) jump(0);
          return !p;
        });
      } else if (ev.key === "Home") {
        ev.preventDefault();
        setPlaying(false);
        jump(0);
      } else if (ev.key === "End") {
        ev.preventDefault();
        setPlaying(false);
        jump(total);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [back, forward, jump, total]);

  useEffect(() => {
    activeMoveRef.current?.scrollIntoView({ block: "nearest" });
  }, [ply]);

  if (!fullGame) {
    return (
      <div className="page">
        <header className="topbar">
          <button className="chip icon-chip" onClick={onBack}><ArrowLeft size={15} /><span>返回</span></button>
          <div className="top-center"><span className="status-pill">记录已损坏</span></div>
          <div className="top-right" />
        </header>
        <div className="home-wrap">
          <p className="sub">这局棋谱无法读取</p>
        </div>
      </div>
    );
  }

  const view = viewRef.current;
  const currentSan = ply > 0 ? fullGame.history[ply - 1]?.san : "";
  const moveNo = ply > 0 ? `${Math.ceil(ply / 2)}${ply % 2 === 1 ? ". " : "... "}` : "";
  const stepText = ply === 0
    ? `开局 · 共 ${total} 步`
    : `第 ${ply} / ${total} 步 · ${moveNo}${currentSan}`;
  const modeText = fullGame.isAi()
    ? `${fullGame.difficulty.emoji} 人机 · ${fullGame.difficulty.label}`
    : fullGame.isOnline()
      ? "在线对战"
      : "双人同屏";
  const resultText = `${fullGame.result}${fullGame.endReason() ? ` · ${fullGame.endReason()}` : ""}`;

  function togglePlay() {
    unlockAudio();
    if (!playing && ply >= total) {
      jump(0);
    }
    setPlaying((p) => !p);
  }

  return (
    <div className="screen replay-screen">
      <header className="topbar">
        <button className="chip icon-chip" onClick={() => { setPlaying(false); onBack(); }}>
          <ArrowLeft size={15} /><span>记录</span>
        </button>
        <div className="top-center">
          <div className={`status-pill ${ply === total ? "over" : ""}`}>
            <span className="status-dot" aria-hidden="true"></span>
            <span>{stepText}</span>
          </div>
        </div>
        <div className="top-right">
          <span className="mode-badge">{modeText}</span>
          <button className="chip icon-chip" onClick={() => setFlipped((f) => !f)} title="翻转棋盘">
            <RefreshCw size={14} /><span>翻转</span>
          </button>
          <button className="chip icon-chip" onClick={() => { setPlaying(false); setShowMoves(true); }}>
            <ScrollText size={14} /><span>棋谱</span>
          </button>
        </div>
      </header>

      <div className="arena">
        <section className="board-stage">
          <div className="board-frame">
            <BoardView boardRef={boardRef} onReady={attachBoard} />
          </div>
        </section>

        <aside className="side-panel">
          <PlayerBar game={view} color={flipped ? 1 : -1} id="top-player" />

          <div className="moves-box">
            <div className="moves-head">
              <span>复盘棋谱 · {fullGame.dateText()}</span>
              <span className="moves-count">{resultText}</span>
            </div>
            <div className="moves-list">
              {!total ? (
                <div className="moves-empty">这局还没有走棋</div>
              ) : (
                Array.from({ length: Math.ceil(total / 2) }).map((_, i) => {
                  const wIdx = i * 2 + 1;
                  const bIdx = i * 2 + 2;
                  const wSan = fullGame.history[i * 2]?.san || "";
                  const bSan = fullGame.history[i * 2 + 1]?.san || "";
                  return (
                    <div className="move-row" key={i}>
                      <span className="move-no">{i + 1}.</span>
                      <button
                        type="button"
                        ref={ply === wIdx ? activeMoveRef : null}
                        className={`move-ply move-btn ${ply === wIdx ? "latest active-ply" : ""}`}
                        onClick={() => { setPlaying(false); jump(wIdx); }}
                      >
                        {wSan}
                      </button>
                      {bSan ? (
                        <button
                          type="button"
                          ref={ply === bIdx ? activeMoveRef : null}
                          className={`move-ply move-btn ${ply === bIdx ? "latest active-ply" : ""}`}
                          onClick={() => { setPlaying(false); jump(bIdx); }}
                        >
                          {bSan}
                        </button>
                      ) : <span />}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <PlayerBar game={view} color={flipped ? -1 : 1} id="bottom-player" />

          <div className="replay-controls">
            <div className="replay-slider-row">
              <span className="replay-step-num">{ply}</span>
              <input
                type="range"
                className="replay-range"
                min={0}
                max={total}
                value={ply}
                aria-label="复盘进度"
                onChange={(e) => {
                  setPlaying(false);
                  jump(Number(e.target.value));
                }}
              />
              <span className="replay-step-num">{total}</span>
            </div>
            <div className="replay-btns">
              <button className="bar-btn" disabled={ply <= 0} onClick={() => { setPlaying(false); jump(0); }} aria-label="开局" title="回到开局">
                <SkipBack size={16} />
              </button>
              <button className="bar-btn" disabled={ply <= 0} onClick={() => { setPlaying(false); back(); }} aria-label="上一步" title="上一步">
                <ChevronLeft size={18} />
              </button>
              <button className="bar-btn play-btn" disabled={total === 0} onClick={togglePlay} aria-label={playing ? "暂停" : "自动播放"} title={playing ? "暂停" : "自动播放"}>
                {playing ? <Pause size={17} /> : <Play size={17} />}
              </button>
              <button className="bar-btn" disabled={ply >= total} onClick={() => { setPlaying(false); unlockAudio(); forward(true); }} aria-label="下一步" title="下一步">
                <ChevronRight size={18} />
              </button>
              <button className="bar-btn" disabled={ply >= total} onClick={() => { setPlaying(false); jump(total); }} aria-label="终局" title="跳到终局">
                <SkipForward size={16} />
              </button>
            </div>
          </div>
        </aside>
      </div>

      <MovesDrawer
        open={showMoves}
        game={fullGame}
        onOpenChange={setShowMoves}
        onDownload={onDownload}
      />
    </div>
  );
}
