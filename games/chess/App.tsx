import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Toaster, toast } from "sonner";
import { ArrowLeft, Flame, Lightbulb, Menu, RefreshCw, ScrollText, Share2, Undo2 } from "lucide-react";
import {
  chessRequest,
  fetchChessMatch,
  fetchCloudSave,
  loadCloudSession,
  pushCloudSave,
  registerArcadePWA
} from "../../shared/arcade-sdk.js";
import { DIFFICULTY_LIST } from "../../shared/chess/difficulty.js";
import { Game, MODE_AI, MODE_ONLINE, MODE_PVP } from "../../shared/chess/game.js";
import { CASTLE_KING, CASTLE_QUEEN } from "../../shared/chess/move.js";
import { creditQuiz, drawQuiz, exportQuizMastery, loadQuizBank, MASTERY, mergeQuizMastery, penalizeQuiz } from "../../shared/chess/quiz.js";
import { battleShareUrl, lobbyJoinUrl, shareBattleInvite } from "../../shared/share.js";
import { chessSfx, unlockAudio } from "../../shared/fx/audio.js";
import { ChessBoard } from "./board.js";
import { pieceDataUrl } from "./pieces.js";
import BoardView from "./BoardView";
import PlayerBar from "./PlayerBar";
import QuizModal, { type QuizState } from "./QuizModal";
import GameMenu from "./GameMenu";
import MovesDrawer from "./MovesDrawer";
import RecordsPage from "./RecordsPage";
import ReplayPage from "./ReplayPage";
import SettingsPage from "./SettingsPage";

const GAME_ID = "chess";
const SAVE_KEY = "kidarcade_chess_v1";
const RECORD_KEY = "kidarcade_chess_records_v1";
const PREF_KEY = "kidarcade_chess_prefs_v1";
const PROGRESS_KEY = "kidarcade_chess_progress_v1";
const FREE_HINTS = 5;
const MIN_AI_THINK_MS = 380;
const PIECE_NAMES = ["", "兵", "马", "象", "车", "后", "王"];

type Prefs = {
  sound: boolean;
  hints: boolean;
  moveMarks: boolean;
  coords: boolean;
  eval: boolean;
  theme: string;
  lastDifficulty: string;
  lastSide: string;
};

function loadPrefs(): Prefs {
  try {
    return {
      sound: true,
      hints: true,
      moveMarks: true,
      coords: true,
      eval: true,
      theme: "forest",
      lastDifficulty: "EASY",
      lastSide: "w",
      ...JSON.parse(localStorage.getItem(PREF_KEY) || "{}")
    };
  } catch {
    return { sound: true, hints: true, moveMarks: true, coords: true, eval: true, theme: "forest", lastDifficulty: "EASY", lastSide: "w" };
  }
}

function loadCurrent() {
  try {
    return Game.fromJson(JSON.parse(localStorage.getItem(SAVE_KEY) || "null"));
  } catch {
    return null;
  }
}

function createInitialLocalGame(prefs: Prefs) {
  const saved = loadCurrent();
  if (saved && !saved.isOver() && saved.history.length && !saved.isOnline()) {
    return saved;
  }
  const color = prefs.lastSide === "b" ? -1 : 1;
  return new Game(MODE_AI, color, prefs.lastDifficulty || "EASY", Date.now());
}

function loadRecords() {
  try {
    const arr = JSON.parse(localStorage.getItem(RECORD_KEY) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function defaultProgress() {
  return { game: "chess", wins: 0, draws: 0, losses: 0, games: 0, stars: 0, streak: 0, bestScore: 0, rankName: "棋盘新朋友" };
}

function chessRankName(wins: number) {
  if (wins >= 20) return "棋坛小冠军";
  if (wins >= 10) return "进攻能手";
  if (wins >= 5) return "开局小能手";
  if (wins >= 2) return "学会易位";
  return "棋盘新朋友";
}

function progressKeyFor(playerId?: string) {
  return playerId ? `${PROGRESS_KEY}:${playerId.toLowerCase()}` : PROGRESS_KEY;
}

function loadProgress(playerId?: string) {
  try {
    const raw = localStorage.getItem(progressKeyFor(playerId))
      || (!playerId ? localStorage.getItem(PROGRESS_KEY) : null)
      || "{}";
    return { ...defaultProgress(), ...JSON.parse(raw) };
  } catch {
    return defaultProgress();
  }
}

function sqLabel(sq: number) {
  return `${"abcdefgh"[sq & 7]}${8 - (sq >> 3)}`;
}

export default function App() {
  const session = loadCloudSession();
  const playerId = session?.id || "guest";
  const battleCode = String(new URLSearchParams(location.search).get("battle") || "").trim().toUpperCase();
  const prefsRef = useRef<Prefs>(loadPrefs());
  const boardRef = useRef<ChessBoard | null>(null);
  const gameRef = useRef<any>(null);
  if (!gameRef.current && !(battleCode && session)) {
    gameRef.current = createInitialLocalGame(prefsRef.current);
  }
  const workerRef = useRef<Worker | null>(null);
  const searchSeq = useRef(0);
  const pollTimer = useRef(0);
  const lastQuizId = useRef("");
  const recordedRef = useRef(false);
  const onlineRef = useRef<any>(null);
  const quizRef = useRef<QuizState | null>(null);
  const aiThinkingRef = useRef(false);
  const hintSearchingRef = useRef(false);

  const [prefs, setPrefs] = useState<Prefs>(prefsRef.current);
  const [screen, setScreen] = useState<"game" | "records" | "replay" | "settings">("game");
  const [replayRecord, setReplayRecord] = useState<any>(null);
  const [tick, setTick] = useState(0);
  const [aiThinking, setAiThinking] = useState(false);
  const [hintSearching, setHintSearching] = useState(false);
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [modal, setModal] = useState<any>(null);
  const [records, setRecords] = useState<any[]>([]);
  const [promo, setPromo] = useState<{ cands: any[]; dragged: boolean } | null>(null);
  const [impact, setImpact] = useState(false);
  const [streak, setStreak] = useState<number>(() => loadProgress(session?.id).streak || 0);
  const [inviteGate, setInviteGate] = useState(!!battleCode && !session);

  const game = gameRef.current;
  const board = boardRef.current;
  const online = onlineRef.current;

  function bump() {
    setTick((n) => n + 1);
  }

  function savePrefs(next = prefsRef.current) {
    prefsRef.current = next;
    setPrefs(next);
    localStorage.setItem(PREF_KEY, JSON.stringify(next));
  }

  function saveCurrent() {
    const g = gameRef.current;
    if (!g || g.isOnline()) return;
    if (g.isOver() || !g.history.length) localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY, JSON.stringify(g.toJson()));
  }

  function addRecord(g: any) {
    const list = loadRecords();
    list.unshift(g.toJson());
    localStorage.setItem(RECORD_KEY, JSON.stringify(list.slice(0, 200)));
  }

  function saveProgress(progress: any) {
    localStorage.setItem(progressKeyFor(session?.id), JSON.stringify(progress));
  }

  function progressSummary(progress: any) {
    return {
      stars: progress.stars,
      wins: progress.wins,
      bestScore: progress.bestScore,
      rankName: progress.rankName
    };
  }

  async function syncProgressFromCloud() {
    if (!session) return;
    try {
      const data = await fetchCloudSave(session, GAME_ID);
      const remote = data?.save;
      if (!remote || typeof remote !== "object") return;
      mergeQuizMastery(playerId, remote.quizMastery);
      const local = loadProgress(session.id);
      const merged = {
        ...defaultProgress(),
        ...local,
        wins: Math.max(local.wins || 0, remote.wins || 0),
        draws: Math.max(local.draws || 0, remote.draws || 0),
        losses: Math.max(local.losses || 0, remote.losses || 0),
        games: Math.max(local.games || 0, remote.games || 0),
        stars: Math.max(local.stars || 0, remote.stars || 0),
        quizMastery: exportQuizMastery(playerId)
      };
      merged.bestScore = merged.wins;
      merged.rankName = chessRankName(merged.wins);
      saveProgress(merged);
      setStreak(merged.streak || 0);
    } catch (_) {}
  }

  function recordResult(g: any) {
    if (!g || g.mode === MODE_PVP) return;
    const progress = loadProgress(session?.id);
    progress.games += 1;
    const playerWon = g.winner === g.playerColor;
    if (g.winner === 0) progress.draws += 1;
    else if (playerWon) {
      progress.wins += 1;
      progress.streak = (progress.streak || 0) + 1;
      const starGain = g.isOnline() ? 2 : g.difficulty.name === "HARD" ? 3 : g.difficulty.name === "MEDIUM" ? 2 : 1;
      progress.stars += starGain;
    } else {
      progress.losses += 1;
      progress.streak = 0;
    }
    progress.bestScore = progress.wins;
    progress.rankName = chessRankName(progress.wins);
    progress.quizMastery = exportQuizMastery(playerId);
    saveProgress(progress);
    setStreak(progress.streak || 0);
    if (session) {
      pushCloudSave(session, GAME_ID, progress, progressSummary(progress)).catch(() => {});
    }
  }

  function showToast(text: string, ms = 2600) {
    toast(text, { duration: ms });
  }

  function punch() {
    setImpact(true);
    window.setTimeout(() => setImpact(false), 180);
  }

  function leaveToLobby() {
    saveCurrent();
    if (gameRef.current?.isOnline()) stopPoll();
    location.href = "../../";
  }

  function ensureWorker() {
    if (!workerRef.current) workerRef.current = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    return workerRef.current;
  }

  function searchAsync(snapshot: any, depth: number, noise: number) {
    const id = ++searchSeq.current;
    return new Promise<any>((resolve, reject) => {
      const w = ensureWorker();
      const onMsg = (ev: MessageEvent) => {
        if (ev.data?.id !== id) return;
        w.removeEventListener("message", onMsg);
        if (ev.data.error) reject(new Error(ev.data.error));
        else resolve(ev.data.move);
      };
      w.addEventListener("message", onMsg);
      w.postMessage({ id, snapshot, depth, noise });
    });
  }

  function myTurn() {
    const g = gameRef.current;
    if (!g || g.isOver()) return false;
    if (g.isAi() || g.isOnline()) return g.e.turn === g.playerColor;
    return true;
  }

  function describeMove(mv: any) {
    const g = gameRef.current;
    if (!mv || !g) return "";
    if (mv.flag === CASTLE_KING) return "短易位（王车易位）";
    if (mv.flag === CASTLE_QUEEN) return "长易位（王车易位）";
    const p = Math.abs(g.e.board[mv.from] || 0);
    const cap = g.e.board[mv.to] !== 0 || mv.flag === 2;
    return `${PIECE_NAMES[p] || "棋子"} ${sqLabel(mv.from)} → ${sqLabel(mv.to)}${cap ? "（吃子）" : ""}`;
  }

  function attachBoard() {
    const g = gameRef.current;
    const next = boardRef.current;
    if (!next || !g) return;
    next.setGame(g);
    next.setFlipped((g.isAi() || g.isOnline()) && g.playerColor === -1);
    next.setShowHints(prefsRef.current.moveMarks);
    next.setShowCoords(prefsRef.current.coords);
    next.setTheme(prefsRef.current.theme || "forest");
    next.setListener({
      onSelect: () => {
        unlockAudio();
        chessSfx.select(prefsRef.current.sound);
      },
      onMove: (cands: any[], dragged: boolean) => {
        if (cands.length > 1) setPromo({ cands, dragged });
        else applyMove(cands[0], !dragged);
      }
    });
    syncBoardLock();
  }

  function syncBoardLock() {
    const g = gameRef.current;
    const b = boardRef.current;
    if (!g || !b) return;
    b.setInteractive(!aiThinkingRef.current && !quizRef.current && myTurn() && !(g.isOnline() && onlineRef.current?.status !== "playing"));
    b.draw();
  }

  function startLocal(mode: string, color: number, diff: string) {
    stopPoll();
    recordedRef.current = false;
    gameRef.current = new Game(mode, color, diff, Date.now());
    localStorage.removeItem(SAVE_KEY);
    setScreen("game");
    setModal(null);
    setPromo(null);
    bump();
    queueMicrotask(() => {
      attachBoard();
      maybeAi();
    });
  }

  function startPlay() {
    const saved = loadCurrent();
    if (saved && !saved.isOver() && saved.history.length && !saved.isOnline()) {
      gameRef.current = saved;
      recordedRef.current = false;
      setScreen("game");
      bump();
      queueMicrotask(() => {
        attachBoard();
        maybeAi();
      });
      return;
    }
    const color = prefsRef.current.lastSide === "b" ? -1 : 1;
    startLocal(MODE_AI, color, prefsRef.current.lastDifficulty || "EASY");
  }

  async function applyMove(move: any, animate: boolean) {
    const g = gameRef.current;
    if (!g || g.isOver() || aiThinkingRef.current) return;
    unlockAudio();
    if (g.isOnline()) {
      try {
        const data = await chessRequest(session, {
          action: "move",
          code: onlineRef.current.code,
          from: move.from,
          to: move.to,
          flag: move.flag,
          promo: move.promo
        });
        applyOnlineState(data, true);
      } catch (err: any) {
        toast.error(err.message || "走棋失败");
      }
      return;
    }
    const fx = g.play(move);
    boardRef.current?.animate(fx, animate);
    if (fx.capSq >= 0) {
      chessSfx.capture(prefsRef.current.sound);
      punch();
      boardRef.current?.shake();
    } else {
      chessSfx.move(prefsRef.current.sound);
    }
    if (g.e.inCheck(g.e.turn)) chessSfx.check(prefsRef.current.sound);
    saveCurrent();
    bump();
    if (g.isOver()) onGameOver();
    else maybeAi();
  }

  function maybeAi() {
    const g = gameRef.current;
    if (!g?.isAi() || g.isOver() || g.e.turn === g.playerColor) return;
    aiThinkingRef.current = true;
    setAiThinking(true);
    syncBoardLock();
    const started = Date.now();
    const snap = g.e.snapshot();
    const d = g.difficulty;
    const pending = searchAsync(snap, d.depth, d.noise);
    const seq = searchSeq.current;
    pending.then((mv) => {
      const wait = Math.max(0, MIN_AI_THINK_MS - (Date.now() - started));
      setTimeout(() => {
        if (seq !== searchSeq.current || !gameRef.current?.isAi()) return;
        aiThinkingRef.current = false;
        setAiThinking(false);
        if (!mv) { bump(); return; }
        const found = gameRef.current.legalMoves().find((m: any) => m.from === mv.from && m.to === mv.to && m.flag === mv.flag && m.promo === mv.promo);
        if (found) applyMove(found, true);
        else bump();
      }, wait);
    }).catch(() => {
      aiThinkingRef.current = false;
      setAiThinking(false);
      bump();
    });
  }

  function performUndo() {
    const g = gameRef.current;
    if (!g || g.isOnline() || !g.history.length) return;
    if (aiThinkingRef.current) {
      searchSeq.current++;
      aiThinkingRef.current = false;
      setAiThinking(false);
      g.undoPly();
    } else if (g.isAi() && g.e.turn === g.playerColor) {
      const n = Math.min(2, g.history.length);
      for (let i = 0; i < n; i++) g.undoPly();
    } else {
      g.undoPly();
    }
    recordedRef.current = false;
    boardRef.current?.refresh();
    chessSfx.undo(prefsRef.current.sound);
    saveCurrent();
    bump();
    showToast("已悔棋，重新想一步吧");
    maybeAi();
  }

  function undo() {
    const g = gameRef.current;
    if (!g || g.isOnline() || quizRef.current) return;
    if (!g.history.length) {
      boardRef.current?.shake();
      showToast("还没有可以悔的棋");
      return;
    }
    const pausedAi = aiThinkingRef.current;
    if (pausedAi) {
      searchSeq.current++;
      aiThinkingRef.current = false;
      setAiThinking(false);
    }
    showQuiz("undo", performUndo, () => {
      if (pausedAi) maybeAi();
    });
  }

  function hint() {
    if (!prefsRef.current.hints || !myTurn() || gameRef.current?.isOnline() || hintSearchingRef.current || quizRef.current) return;
    if (gameRef.current.hintUses >= FREE_HINTS) showQuiz("hint", revealHint);
    else revealHint();
  }

  function revealHint() {
    const g = gameRef.current;
    if (!myTurn() || hintSearchingRef.current || !g) return;
    hintSearchingRef.current = true;
    setHintSearching(true);
    const ply = g.history.length;
    const snap = g.e.snapshot();
    searchAsync(snap, 3, 0).then((mv) => {
      hintSearchingRef.current = false;
      setHintSearching(false);
      if (!gameRef.current || ply !== gameRef.current.history.length || !mv) {
        bump();
        return;
      }
      gameRef.current.hintUses++;
      saveCurrent();
      chessSfx.hint(prefsRef.current.sound);
      boardRef.current?.setHint(mv);
      bump();
      showToast(`建议走法：${describeMove(mv)}`, 3600);
    }).catch(() => {
      hintSearchingRef.current = false;
      setHintSearching(false);
      bump();
      showToast("暂时算不出提示，请再点一次");
    });
  }

  function showQuiz(kind: "undo" | "hint", onPass: () => void, onCancel: (() => void) | null = null) {
    if (quizRef.current) return;
    const q = drawQuiz(lastQuizId.current, playerId);
    lastQuizId.current = q.id;
    const next: QuizState = { kind, q, missed: false, disabled: [], msg: "", onPass, onCancel: onCancel || undefined };
    quizRef.current = next;
    setQuiz(next);
    syncBoardLock();
  }

  function answerQuiz(index: number) {
    const current = quizRef.current;
    if (!current) return;
    if (index === current.q.answer) {
      const credit = !current.missed && current.q.fixed ? creditQuiz(current.q.id, playerId) : null;
      quizRef.current = null;
      setQuiz(null);
      if (credit?.added) {
        const tip = credit.masteredNow
          ? "这道题已经掌握啦，以后不会再考你"
          : `一次答对（熟练度 ${credit.passes}/${MASTERY}），今天这题先休息`;
        showToast(tip, 2800);
        if (session) {
          const progress = loadProgress(session.id);
          progress.quizMastery = exportQuizMastery(playerId);
          saveProgress(progress);
          pushCloudSave(session, GAME_ID, progress, progressSummary(progress)).catch(() => {});
        }
      }
      current.onPass();
      syncBoardLock();
    } else {
      chessSfx.wrong(prefsRef.current.sound);
      if (!current.missed && current.q.fixed) {
        penalizeQuiz(current.q.id, playerId);
      }
      const next = {
        ...current,
        missed: true,
        disabled: [...current.disabled, index],
        msg: "还不对，再选一次。选对后仍可继续。"
      };
      quizRef.current = next;
      setQuiz(next);
    }
  }

  function onGameOver() {
    const g = gameRef.current;
    if (!g) return;
    stopPoll();
    if (!recordedRef.current && g.history.length) {
      addRecord(g);
      recordResult(g);
      recordedRef.current = true;
    }
    localStorage.removeItem(SAVE_KEY);
    const playerWon = g.winner !== 0 && (!g.isAi() && !g.isOnline() ? true : g.winner === g.playerColor);
    if (playerWon) {
      chessSfx.win(prefsRef.current.sound);
      boardRef.current?.confetti();
    } else if (g.winner !== 0) {
      chessSfx.lose(prefsRef.current.sound);
    }
    setTimeout(() => setModal({ type: "end" }), 700);
  }

  async function resign() {
    setModal(null);
    const g = gameRef.current;
    if (!g || g.isOver()) return;
    if (g.isOnline()) {
      try {
        const data = await chessRequest(session, { action: "resign", code: onlineRef.current.code });
        applyOnlineState(data, false);
      } catch (err: any) {
        toast.error(err.message || "认输失败");
      }
      return;
    }
    searchSeq.current++;
    aiThinkingRef.current = false;
    setAiThinking(false);
    const loser = g.isAi() ? g.playerColor : g.e.turn;
    g.resign(loser);
    bump();
    onGameOver();
  }

  function download(name: string, text: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = name;
    a.click();
  }

  async function shareRoom(code: string) {
    const result = await shareBattleInvite("chess", code);
    if (result === "copied") toast.success("邀请链接已复制");
    else if (result === "failed") toast.error("复制失败，请长按上面的链接发给好友");
  }

  function enterOnline(data: any) {
    onlineRef.current = data;
    history.replaceState(null, "", `./?battle=${encodeURIComponent(data.code)}`);
    applyOnlineState(data, false);
    setScreen("game");
    bump();
    queueMicrotask(() => {
      attachBoard();
      startPoll();
    });
    if (data.status === "waiting") setModal({ type: "wait", code: data.code });
  }

  function applyOnlineState(data: any, animate: boolean) {
    onlineRef.current = data;
    const names = { white: data.hostName, black: data.guestName || "等待好友" };
    const next = Game.fromMoves(data.moves || [], {
      mode: MODE_ONLINE,
      playerColor: data.myColor || 1,
      names,
      startedAt: Date.now(),
      resigned: data.resignedColor ? (data.winnerId === data.hostId ? 1 : -1) : undefined
    });
    if (!next) return;
    const prevLen = gameRef.current?.history.length || 0;
    gameRef.current = next;
    gameRef.current.playerColor = data.myColor || 1;
    gameRef.current.names = names;
    if (boardRef.current) {
      boardRef.current.setGame(gameRef.current);
      if (animate && gameRef.current.history.length > prevLen) {
        const last = gameRef.current.history[gameRef.current.history.length - 1];
        boardRef.current.animate({
          move: last.undo.m,
          moverPiece: last.undo.m.promo ? (gameRef.current.e.board[last.undo.m.to] > 0 ? 1 : -1) : gameRef.current.e.board[last.undo.m.to],
          capSq: last.undo.capSq,
          capPiece: last.undo.cap,
          rookFrom: -1,
          rookTo: -1,
          check: gameRef.current.e.inCheck(gameRef.current.e.turn)
        });
        if (last.undo.capSq >= 0) {
          chessSfx.capture(prefsRef.current.sound);
          punch();
        } else chessSfx.move(prefsRef.current.sound);
      }
    }
    bump();
    if (data.status === "finished") stopPoll();
    if (gameRef.current.isOver() && !recordedRef.current) onGameOver();
  }

  async function pollOnlineOnce() {
    if (document.hidden || !onlineRef.current?.code || !session) return;
    try {
      const data = await fetchChessMatch(session, onlineRef.current.code);
      const prev = onlineRef.current;
      const movesChanged = data.moves.length !== (prev?.moves || []).length;
      const metaChanged = data.status !== prev?.status || data.guestId !== prev?.guestId || data.result !== prev?.result;
      if (!gameRef.current || movesChanged || data.updatedAt !== prev?.updatedAt) {
        applyOnlineState(data, true);
      } else {
        onlineRef.current = data;
        if (metaChanged) bump();
      }
      if (data.status === "finished") stopPoll();
    } catch (_) {}
  }

  function startPoll() {
    stopPoll();
    pollTimer.current = window.setInterval(pollOnlineOnce, 800);
  }

  function stopPoll() {
    if (pollTimer.current) clearInterval(pollTimer.current);
    pollTimer.current = 0;
  }

  useEffect(() => {
    let cancelled = false;
    registerArcadePWA("/sw.js");
    const onVisible = () => {
      if (!document.hidden && onlineRef.current?.code && onlineRef.current?.status !== "finished") {
        pollOnlineOnce();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    // 云端进度和题库放到后台同步，避免阻塞棋盘开局或进房间
    syncProgressFromCloud();
    loadQuizBank();

    if (battleCode && session) {
      (async () => {
        try {
          const data = await chessRequest(session, { action: "join", code: battleCode }).catch(() => fetchChessMatch(session, battleCode));
          if (!cancelled) enterOnline(data);
        } catch (err: any) {
          if (cancelled) return;
          toast.error(err?.message || "进不去这个房间");
          startPlay();
        }
      })();
    } else {
      if (battleCode && !session) setInviteGate(true);
      attachBoard();
      maybeAi();
    }

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      stopPoll();
      boardRef.current?.destroy();
      workerRef.current?.terminate();
    };
  }, []);

  useEffect(() => {
    if (screen === "records") setRecords(loadRecords());
    if (screen === "game" && gameRef.current && boardRef.current) attachBoard();
  }, [screen]);

  useEffect(() => {
    syncBoardLock();
  }, [aiThinking, hintSearching, quiz, tick]);

  const statusText = (() => {
    if (!game) return battleCode && session ? `正在进入房间 ${battleCode}…` : "对局";
    const inCheck = !game.isOver() && game.e.inCheck(game.e.turn);
    if (game.isOver()) return game.winner === 0 ? `和棋 · ${game.endReason()}` : `${game.winner > 0 ? "白方胜" : "黑方胜"} · ${game.endReason()}`;
    if (game.isOnline() && online?.status === "waiting") return `房间 ${online.code} · 等待好友`;
    if (aiThinking) return "NOVA-9 思考中…";
    if (game.isAi() || game.isOnline()) return inCheck ? "将军！轮到你了" : (myTurn() ? "轮到你了" : "等待对方落子");
    return `${inCheck ? "将军！" : ""}${game.e.turn > 0 ? "白方行棋" : "黑方行棋"}`;
  })();

  const inCheck = !!(game && !game.isOver() && game.e.inCheck(game.e.turn));
  const flipped = !!board?.flipped;
  const freeLeft = game ? Math.max(0, FREE_HINTS - game.hintUses) : FREE_HINTS;

  if (screen === "records") {
    return (
      <RecordsPage
        records={records}
        onBack={() => { setScreen("game"); queueMicrotask(attachBoard); }}
        onReplay={(rec) => {
          setReplayRecord(rec);
          setScreen("replay");
        }}
        onDelete={(i) => {
          const next = loadRecords();
          next.splice(i, 1);
          localStorage.setItem(RECORD_KEY, JSON.stringify(next));
          setRecords(next);
        }}
        onClearAll={() => {
          localStorage.removeItem(RECORD_KEY);
          setRecords([]);
        }}
      />
    );
  }

  if (screen === "replay" && replayRecord) {
    return (
      <ReplayPage
        record={replayRecord}
        prefs={prefs}
        onBack={() => setScreen("records")}
        onDownload={download}
      />
    );
  }

  if (screen === "settings") {
    return (
      <SettingsPage
        prefs={prefs}
        onBack={() => { setScreen("game"); queueMicrotask(attachBoard); }}
        onToggle={(key, value) => {
          savePrefs({ ...prefsRef.current, [key]: value });
          boardRef.current?.setShowHints(prefsRef.current.moveMarks);
          boardRef.current?.setShowCoords(prefsRef.current.coords);
        }}
        onTheme={(id) => {
          savePrefs({ ...prefsRef.current, theme: id });
          boardRef.current?.setTheme(id);
        }}
      />
    );
  }

  return (
    <div className={`screen game-screen ${impact ? "impact" : ""}`}>
      <Toaster position="top-center" richColors />
      <header className="topbar">
        <button className="chip icon-chip" onClick={leaveToLobby}><ArrowLeft size={15} /><span>大厅</span></button>
        <div className="top-center">
          <div className={`status-pill ${inCheck ? "check" : ""} ${aiThinking ? "thinking" : ""} ${game?.isOver() ? "over" : ""}`}>
            <span className="status-dot" aria-hidden="true"></span>
            <span>{statusText}</span>
          </div>
        </div>
        <div className="top-right">
          {streak >= 2 && (
            <span className="streak-badge"><Flame size={13} />{streak} 连胜</span>
          )}
          <span className="mode-badge">
            {game?.isAi()
              ? `${game.difficulty.emoji} 人机 · ${game.difficulty.label}`
              : game?.isOnline()
                ? `在线 · ${online?.code || ""}`
                : !game && battleCode && session
                  ? `在线 · ${battleCode}`
                  : "双人同屏"}
          </span>
          <button className="chip icon-chip" onClick={() => setModal({ type: "menu" })}><Menu size={15} /><span>菜单</span></button>
        </div>
      </header>
      <div className="arena">
        <section className="board-stage">
          <div className="board-frame">
            <BoardView boardRef={boardRef} onReady={attachBoard} />
          </div>
        </section>
        <aside className="side-panel">
          <PlayerBar game={game} color={flipped ? 1 : -1} id="top-player" />
          <div className={`eval-box ${prefs.eval ? "" : "hidden"}`}>
            <span className="eval-tag">白</span>
            <div className="eval"><div style={{ width: `${game ? Math.max(8, Math.min(92, 50 + game.e.evaluate() / 20)) : 50}%` }}></div></div>
            <span className="eval-tag">黑</span>
          </div>
          <div className="moves-box">
            <div className="moves-head">
              <span>对局棋谱</span>
              <span className="moves-count">{game?.history.length ? `第 ${Math.max(1, Math.ceil(game.history.length / 2))} 回合 · ${game.history.length} 步` : "准备开局"}</span>
            </div>
            <div className="moves-list">
              {!game?.history.length ? <div className="moves-empty">点击或拖动棋子开始走棋</div> : Array.from({ length: Math.ceil(game.history.length / 2) }).map((_, i) => {
                const w = game.history[i * 2]?.san || "";
                const b = game.history[i * 2 + 1]?.san || "";
                return (
                  <div className="move-row" key={i}>
                    <span className="move-no">{i + 1}.</span>
                    <span className={`move-ply ${i * 2 === game.history.length - 1 ? "latest" : ""}`}>{w}</span>
                    <span className={`move-ply ${i * 2 + 1 === game.history.length - 1 ? "latest" : ""}`}>{b}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <PlayerBar game={game} color={flipped ? -1 : 1} id="bottom-player" />
          <div className="actions">
            <motion.button className="bar-btn undo-btn" whileTap={{ scale: 0.96 }} disabled={!game || game.isOnline() || !game.history.length || !!quiz} onClick={undo}>
              <Undo2 size={15} />
              <span>悔棋</span>
              {!game?.isOnline() && <span className="btn-badge quiz">答题</span>}
            </motion.button>
            <motion.button className="bar-btn hint-btn" whileTap={{ scale: 0.96 }} disabled={!prefs.hints || !myTurn() || !!game?.isOnline() || hintSearching || !!quiz} onClick={hint}>
              <Lightbulb size={15} />
              {hintSearching ? <span>计算中</span> : <><span>提示</span>{freeLeft > 0 ? <span className="btn-badge">{freeLeft}</span> : <span className="btn-badge quiz">答题</span>}</>}
            </motion.button>
            <motion.button className="bar-btn" whileTap={{ scale: 0.96 }} onClick={() => { boardRef.current?.setFlipped(!boardRef.current.flipped); bump(); }}>
              <RefreshCw size={15} /><span>翻转</span>
            </motion.button>
            <motion.button className="bar-btn" whileTap={{ scale: 0.96 }} onClick={() => setModal({ type: "moves" })}>
              <ScrollText size={15} /><span>棋谱</span>
            </motion.button>
          </div>
        </aside>
      </div>

      {promo && game && (
        <div className="mask">
          <div className="card">
            <h2>升变 · 选择新棋子</h2>
            <div className="promo-row">
              {[5, 4, 3, 2].map((t) => (
                <button key={t} onClick={() => {
                  const found = promo.cands.find((m) => m.promo === t);
                  const dragged = promo.dragged;
                  setPromo(null);
                  if (found) applyMove(found, !dragged);
                }}>
                  <img src={pieceDataUrl(t * (game.e.turn > 0 ? 1 : -1))} alt={PIECE_NAMES[t]} />
                  <span>{PIECE_NAMES[t]}</span>
                </button>
              ))}
            </div>
            <button className="btn" onClick={() => { setPromo(null); boardRef.current?.clearSelection(); }}>取消</button>
          </div>
        </div>
      )}

      {quiz && (
        <QuizModal
          quiz={quiz}
          game={game}
          onAnswer={answerQuiz}
          onCancel={() => { const cancel = quiz.onCancel; quizRef.current = null; setQuiz(null); cancel?.(); syncBoardLock(); }}
        />
      )}

      <GameMenu
        open={modal?.type === "menu"}
        game={game}
        sound={prefs.sound}
        theme={prefs.theme || "forest"}
        onOpenChange={(open) => { if (!open && modal?.type === "menu") setModal(null); }}
        onNewGame={() => { setModal(null); startLocal(game.mode, game.playerColor, game.difficulty.name); }}
        onCycleDifficulty={() => {
          const names = DIFFICULTY_LIST.map((d: any) => d.name);
          const next = names[(names.indexOf(game.difficulty.name) + 1) % names.length];
          savePrefs({ ...prefsRef.current, lastDifficulty: next });
          setModal(null);
          startLocal(MODE_AI, game.playerColor, next);
        }}
        onSwitchSide={() => {
          const next = game.playerColor > 0 ? -1 : 1;
          savePrefs({ ...prefsRef.current, lastSide: next > 0 ? "w" : "b" });
          setModal(null);
          startLocal(MODE_AI, next, game.difficulty.name);
        }}
        onSwitchMode={() => {
          setModal(null);
          if (game.mode === MODE_PVP) startLocal(MODE_AI, prefsRef.current.lastSide === "b" ? -1 : 1, prefsRef.current.lastDifficulty || "EASY");
          else startLocal(MODE_PVP, 1, prefsRef.current.lastDifficulty);
        }}
        onSelectTheme={(id) => {
          savePrefs({ ...prefsRef.current, theme: id });
          boardRef.current?.setTheme(id);
        }}
        onToggleSound={() => { savePrefs({ ...prefsRef.current, sound: !prefsRef.current.sound }); }}
        onRecords={() => { setModal(null); saveCurrent(); setScreen("records"); }}
        onSettings={() => { setModal(null); saveCurrent(); setScreen("settings"); }}
        onResign={resign}
        onLobby={() => { setModal(null); leaveToLobby(); }}
      />

      <MovesDrawer
        open={modal?.type === "moves"}
        game={game}
        onOpenChange={(open) => { if (!open && modal?.type === "moves") setModal(null); }}
        onDownload={download}
      />

      {modal?.type === "end" && game && (
        <div className="mask">
          <motion.div className="card" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
            <h2>{game.winner === 0 ? "和棋" : game.isAi() ? (game.winner === game.playerColor ? "你赢了！" : "NOVA-9 获胜") : game.isOnline() ? (game.winner === game.playerColor ? "你赢了！" : "对方获胜") : (game.winner > 0 ? "白方胜利" : "黑方胜利")}</h2>
            <p>{game.endReason()} · 共 {Math.ceil(game.history.length / 2)} 回合{streak >= 2 ? ` · 当前 ${streak} 连胜` : ""}</p>
            {!game.isOnline() && <button className="btn primary" onClick={() => { setModal(null); startLocal(game.mode, game.playerColor, game.difficulty.name); }}>再来一局</button>}
            {game.history.length > 0 && (
              <button className="btn" onClick={() => { setModal(null); setReplayRecord(game.toJson()); setScreen("replay"); }}>复盘本局</button>
            )}
            <button className="btn" onClick={() => setModal({ type: "moves" })}>查看棋谱</button>
            <button className="btn" onClick={() => { setModal(null); leaveToLobby(); }}>返回</button>
          </motion.div>
        </div>
      )}

      {inviteGate && battleCode && (
        <div className="mask">
          <div className="card">
            <h2>好友邀请你下棋</h2>
            <div className="online-code">{battleCode}</div>
            <p>先登录，就能直接进入这个房间。你执黑，好友执白。</p>
            <a className="btn primary" href={lobbyJoinUrl("chess", battleCode)}>先登录再进入</a>
            <button className="btn" onClick={() => setInviteGate(false)}>先看看棋盘</button>
          </div>
        </div>
      )}

      {modal?.type === "wait" && (
        <div className="mask">
          <div className="card">
            <h2>邀请好友</h2>
            <div className="online-code">{modal.code}</div>
            <p>把链接发给好友，对方打开就能进房间。你执白，好友执黑。</p>
            <input className="share-link" readOnly value={battleShareUrl("chess", modal.code)} onFocus={(e) => e.currentTarget.select()} />
            <button className="btn primary icon-row" onClick={() => shareRoom(modal.code)}><Share2 size={16} />分享链接</button>
            <button className="btn" onClick={() => setModal(null)}>知道了</button>
          </div>
        </div>
      )}
    </div>
  );
}
