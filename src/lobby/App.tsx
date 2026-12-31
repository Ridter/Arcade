import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Keyboard, Play, Smartphone, Swords, Trophy, User, X } from "lucide-react";
import {
  authPlayer,
  battleRequest,
  chessRequest,
  fetchLeaderboard,
  loadCloudSession,
  registerArcadePWA,
  saveCloudSession
} from "../../shared/arcade-sdk.js";
import { useAuthForm } from "../shared/useAuthForm";

type Session = { id: string; nickname: string; token: string } | null;
type ModalKind = "profile" | "leaderboard" | "battle" | null;
type LeaderRow = { id: string; nickname: string; rankName?: string; wins?: number; totalStars?: number };

function readInvite() {
  const params = new URLSearchParams(location.search);
  const game = params.get("join") === "chess" ? "chess" : params.get("join") === "typing" ? "typing" : "";
  const code = String(params.get("battle") || "").trim().toUpperCase();
  if (!game || !/^[A-Z0-9]{4}$/.test(code)) return null;
  return { game, code } as { game: "typing" | "chess"; code: string };
}

export default function App() {
  const [session, setSession] = useState<Session>(() => loadCloudSession());
  const [modal, setModal] = useState<ModalKind>(null);
  const [battleMode, setBattleMode] = useState<"create" | "join">("create");
  const [battleGame, setBattleGame] = useState<"typing" | "chess">("typing");
  const [pendingBattle, setPendingBattle] = useState(false);
  const [leaderboardGame, setLeaderboardGame] = useState("");
  const [battleMsg, setBattleMsg] = useState("");
  const [battleOk, setBattleOk] = useState(false);
  const [courseId, setCourseId] = useState("1");
  const [hostRole, setHostRole] = useState<"police" | "thief">("police");
  const [roomCode, setRoomCode] = useState("");
  const [lbRows, setLbRows] = useState<LeaderRow[] | null>(null);
  const [lbError, setLbError] = useState("正在读取排行榜...");
  const inviteRef = useRef<{ game: "typing" | "chess"; code: string } | null>(readInvite());
  const auth = useAuthForm();

  useEffect(() => {
    registerArcadePWA("/sw.js");
  }, []);

  useEffect(() => {
    const invite = inviteRef.current;
    if (!invite) return;
    setBattleGame(invite.game);
    setRoomCode(invite.code);
    setBattleMode("join");
    if (!session) {
      setPendingBattle(true);
      setModal("profile");
      auth.setPrompt("好友邀请你一起玩，先登录", false);
      auth.loadCaptcha();
      return;
    }
    joinInvite(invite.game, invite.code, session);
  }, []);

  const modalTitle = useMemo(() => {
    if (modal === "leaderboard") return "排行榜";
    if (modal === "battle") return battleGame === "chess" ? "象棋对战" : "好友对战";
    return "登录";
  }, [modal, battleGame]);

  async function loadLeaderboard(gameId = leaderboardGame) {
    setLbRows(null);
    setLbError("正在读取排行榜...");
    try {
      const data = await fetchLeaderboard(gameId);
      if (!data?.ok) {
        setLbError(data?.error || "暂时看不到排行榜");
        return;
      }
      if (!data.list?.length) {
        setLbError("还没有人上榜");
        return;
      }
      setLbRows(data.list);
      setLbError("");
    } catch (_) {
      setLbError("排行榜暂时打不开");
    }
  }

  function openModal(kind: ModalKind) {
    setModal(kind);
    auth.setPrompt("", false);
    setBattleMsg("");
    if (kind === "leaderboard") loadLeaderboard();
    if (kind === "profile" && !session) auth.loadCaptcha();
  }

  function openBattle(game: "typing" | "chess") {
    setBattleGame(game);
    if (!session) {
      setPendingBattle(true);
      openModal("profile");
      auth.setPrompt("对战前先登录", false);
      return;
    }
    openModal("battle");
  }

  async function handleAuthSubmit() {
    const res = await auth.runSubmit((params) => authPlayer(params));
    if (!res) return;
    setSession(res.session);
    if (pendingBattle) {
      setPendingBattle(false);
      const invite = inviteRef.current;
      if (invite) joinInvite(invite.game, invite.code, res.session);
      else openModal("battle");
    }
  }

  function goBattle(code: string, game = battleGame) {
    const path = game === "chess" ? "./games/chess/" : "./games/typing/";
    location.href = `${path}?battle=${encodeURIComponent(code)}`;
  }

  async function joinInvite(game: "typing" | "chess", code: string, current = session) {
    setBattleGame(game);
    setBattleMode("join");
    setRoomCode(code);
    setModal("battle");
    setBattleOk(true);
    setBattleMsg("正在进入好友的房间...");
    try {
      const data = game === "chess"
        ? await chessRequest(current, { action: "join", code })
        : await battleRequest(current, { action: "join", code });
      goBattle(data.code, game);
    } catch (err: any) {
      setBattleOk(false);
      setBattleMsg(err.message || "进不去这个房间");
    }
  }

  async function createRoom() {
    setBattleOk(true);
    setBattleMsg("正在创建房间...");
    try {
      const data = battleGame === "chess"
        ? await chessRequest(session, { action: "create" })
        : await battleRequest(session, {
            action: "create",
            courseId: Number(courseId) || 1,
            speedKey: "easy",
            hostRole
          });
      goBattle(data.code);
    } catch (err) {
      setBattleOk(false);
      setBattleMsg(err.message || "创建失败");
    }
  }

  async function joinRoom() {
    const code = roomCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) {
      setBattleOk(false);
      setBattleMsg("房间号是 4 位");
      return;
    }
    setBattleOk(true);
    setBattleMsg("正在进入房间...");
    try {
      const data = battleGame === "chess"
        ? await chessRequest(session, { action: "join", code })
        : await battleRequest(session, { action: "join", code });
      goBattle(data.code);
    } catch (err) {
      setBattleOk(false);
      setBattleMsg(err.message || "进不去这个房间");
    }
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <span className="logo-mark" aria-hidden="true"></span>
          <strong>Kid Arcade</strong>
        </div>
        <div className="top-actions">
          <motion.button className={`chip ${session ? "logged-in" : ""}`} whileTap={{ scale: 0.96 }} onClick={() => openModal("profile")}>
            <User size={16} />
            <span>{session ? session.nickname : "登录"}</span>
          </motion.button>
          <motion.button className="chip gold" whileTap={{ scale: 0.96 }} onClick={() => openModal("leaderboard")}>
            <Trophy size={16} />
            <span>排行榜</span>
          </motion.button>
        </div>
      </header>

      <main className="hero">
        <p className="eyebrow">小朋友小游戏</p>
        <h1>选一个游戏</h1>
        <div className="game-grid">
          <motion.article className="game-card" whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 320, damping: 22 }}>
            <div className="game-art" aria-hidden="true">
              <svg viewBox="0 0 320 132" className="game-scene">
                <rect width="320" height="132" fill="#7dd3fc" />
                <circle cx="272" cy="28" r="16" fill="#fde047" />
                <path d="M0 86 C 50 64, 90 104, 140 82 C 190 60, 230 98, 320 74 L 320 132 L 0 132 Z" fill="#4ade80" />
                <path d="M18 108 C 80 86, 130 122, 190 100 C 230 86, 270 112, 304 98" fill="none" stroke="#166534" strokeWidth="8" strokeLinecap="round" />
                <g transform="translate(58 46)">
                  <circle cx="22" cy="16" r="13" fill="#fde68a" stroke="#1f2430" strokeWidth="3" />
                  <rect x="10" y="29" width="24" height="28" rx="8" fill="#2563eb" stroke="#1f2430" strokeWidth="3" />
                  <rect x="6" y="10" width="32" height="10" rx="5" fill="#1d4ed8" stroke="#1f2430" strokeWidth="3" />
                  <circle cx="17" cy="16" r="2" fill="#1f2430" />
                  <circle cx="27" cy="16" r="2" fill="#1f2430" />
                </g>
                <g transform="translate(188 50)">
                  <circle cx="22" cy="16" r="13" fill="#fdba74" stroke="#1f2430" strokeWidth="3" />
                  <rect x="10" y="29" width="24" height="28" rx="8" fill="#111827" stroke="#1f2430" strokeWidth="3" />
                  <rect x="9" y="11" width="26" height="8" rx="4" fill="#111827" />
                  <circle cx="17" cy="17" r="2" fill="#f8fafc" />
                  <circle cx="27" cy="17" r="2" fill="#f8fafc" />
                </g>
              </svg>
            </div>
            <div className="game-head">
              <h2>键盘大追捕</h2>
              <span className="device-tag kb"><Keyboard size={13} />需实体键盘</span>
            </div>
            <p>打字闯关，也可以和好友比速度。</p>
            <div className="hero-actions">
              <motion.a className="btn primary" href="./games/typing/" whileTap={{ scale: 0.97 }}><Play size={17} />自己玩</motion.a>
              <motion.button className="btn battle" whileTap={{ scale: 0.97 }} onClick={() => openBattle("typing")}><Swords size={17} />好友对战</motion.button>
            </div>
          </motion.article>
          <motion.article className="game-card" whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 320, damping: 22 }}>
            <div className="game-art" aria-hidden="true">
              <svg viewBox="0 0 320 132" className="game-scene">
                <rect width="320" height="132" fill="#f3e7cf" />
                <g fill="#64956d">
                  <rect x="40" y="0" width="40" height="44" /><rect x="120" y="0" width="40" height="44" /><rect x="200" y="0" width="40" height="44" /><rect x="280" y="0" width="40" height="44" />
                  <rect x="0" y="44" width="40" height="44" /><rect x="80" y="44" width="40" height="44" /><rect x="160" y="44" width="40" height="44" /><rect x="240" y="44" width="40" height="44" />
                  <rect x="40" y="88" width="40" height="44" /><rect x="120" y="88" width="40" height="44" /><rect x="200" y="88" width="40" height="44" /><rect x="280" y="88" width="40" height="44" />
                </g>
                <text x="20" y="32" textAnchor="middle" fontSize="26">♜</text>
                <text x="60" y="32" textAnchor="middle" fontSize="26">♞</text>
                <text x="100" y="32" textAnchor="middle" fontSize="26">♝</text>
                <text x="140" y="32" textAnchor="middle" fontSize="26">♛</text>
                <text x="180" y="32" textAnchor="middle" fontSize="26">♚</text>
                <text x="220" y="32" textAnchor="middle" fontSize="26">♝</text>
                <text x="260" y="32" textAnchor="middle" fontSize="26">♞</text>
                <text x="300" y="32" textAnchor="middle" fontSize="26">♜</text>
                <text x="20" y="76" textAnchor="middle" fontSize="22">♟</text>
                <text x="60" y="76" textAnchor="middle" fontSize="22">♟</text>
                <text x="100" y="76" textAnchor="middle" fontSize="22">♟</text>
                <text x="140" y="76" textAnchor="middle" fontSize="22">♟</text>
                <text x="180" y="76" textAnchor="middle" fontSize="22">♟</text>
                <text x="220" y="76" textAnchor="middle" fontSize="22">♟</text>
                <text x="260" y="76" textAnchor="middle" fontSize="22">♟</text>
                <text x="300" y="76" textAnchor="middle" fontSize="22">♟</text>
                <text x="20" y="120" textAnchor="middle" fontSize="24">♖</text>
                <text x="60" y="120" textAnchor="middle" fontSize="24">♘</text>
                <text x="100" y="120" textAnchor="middle" fontSize="24">♗</text>
                <text x="140" y="120" textAnchor="middle" fontSize="24">♕</text>
                <text x="180" y="120" textAnchor="middle" fontSize="24">♔</text>
                <text x="220" y="120" textAnchor="middle" fontSize="24">♗</text>
                <text x="260" y="120" textAnchor="middle" fontSize="24">♘</text>
                <text x="300" y="120" textAnchor="middle" fontSize="24">♖</text>
              </svg>
            </div>
            <div className="game-head">
              <h2>国际象棋</h2>
              <span className="device-tag all"><Smartphone size={13} />手机/平板/电脑</span>
            </div>
            <p>人机对战、双人同屏，也可以在线对弈。</p>
            <div className="hero-actions">
              <motion.a className="btn primary" href="./games/chess/" whileTap={{ scale: 0.97 }}><Play size={17} />自己玩</motion.a>
              <motion.button className="btn battle" whileTap={{ scale: 0.97 }} onClick={() => openBattle("chess")}><Swords size={17} />好友对战</motion.button>
            </div>
          </motion.article>
        </div>
      </main>

      {modal && (
        <div className="modal-mask">
          <motion.div className="modal-card" initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
            <div className="modal-head">
              <h3>{modalTitle}</h3>
              <button className="close-x" onClick={() => setModal(null)} aria-label="关闭"><X size={18} /></button>
            </div>

            {modal === "profile" && (
              <div className="panel-body">
                {!session ? (
                  <div>
                    <div className="tab-row">
                      <button className={`seg-btn ${auth.authMode === "login" ? "active" : ""}`} onClick={() => auth.switchMode("login")}>登录</button>
                      <button className={`seg-btn ${auth.authMode === "register" ? "active" : ""}`} onClick={() => auth.switchMode("register")}>注册</button>
                    </div>
                    <div className="form-stack">
                      <label className="field">
                        <span>昵称</span>
                        <input type="text" maxLength={16} placeholder="比如 乐乐" autoComplete="username" value={auth.nickname} onChange={(e) => auth.setNickname(e.target.value)} />
                      </label>
                      <label className="field">
                        <span>6 位字母或数字</span>
                        <input type="password" maxLength={6} autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="6 位字母或数字" autoComplete="current-password" value={auth.pin} onChange={(e) => auth.setPin(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") handleAuthSubmit(); }} />
                      </label>
                      <label className="field">
                        <span>验证题</span>
                        <div className="captcha-row">
                          <strong>{auth.question}</strong>
                          <button type="button" className="chip" onClick={auth.loadCaptcha}>换一题</button>
                        </div>
                        <input type="text" maxLength={2} inputMode="numeric" placeholder="写出答案" autoComplete="off" value={auth.captcha} onChange={(e) => auth.setCaptcha(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") handleAuthSubmit(); }} />
                      </label>
                      {auth.authMsg && <div className={`msg-box ${auth.authOk ? "ok" : ""}`}>{auth.authMsg}</div>}
                      <button className="btn primary" disabled={auth.authBusy} onClick={handleAuthSubmit}>{auth.authMode === "register" ? "注册" : "登录"}</button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="profile-box">
                      <div className="profile-name">{session.nickname}</div>
                    </div>
                    <button className="chip" onClick={() => { saveCloudSession(null); setSession(null); auth.loadCaptcha(); }}>退出</button>
                  </div>
                )}
              </div>
            )}

            {modal === "leaderboard" && (
              <div className="panel-body">
                <div className="tab-row">
                  {[["", "总榜"], ["typing", "键盘大追捕"], ["chess", "国际象棋"]].map(([id, label]) => (
                    <button key={id || "all"} className={`seg-btn ${leaderboardGame === id ? "active" : ""}`} onClick={() => { setLeaderboardGame(id); loadLeaderboard(id); }}>{label}</button>
                  ))}
                </div>
                <div className="lb-list">
                  {lbRows ? lbRows.map((row, idx) => {
                    const isMe = session && session.id === row.id;
                    const score = leaderboardGame === "chess" ? `${row.wins || 0} 胜` : `★ ${row.totalStars}`;
                    return (
                      <div className={`lb-row ${isMe ? "me" : ""}`} key={row.id}>
                        <div className="lb-rank">{idx + 1}</div>
                        <div>
                          <div className="lb-name">{row.nickname}{isMe ? "（我）" : ""}</div>
                          <div className="lb-sub">{row.rankName || "小玩家"}</div>
                        </div>
                        <div>{score}</div>
                      </div>
                    );
                  }) : <div className="lb-empty">{lbError}</div>}
                </div>
              </div>
            )}

            {modal === "battle" && (
              <div className="panel-body">
                <div className="tab-row">
                  <button className={`seg-btn ${battleMode === "create" ? "active" : ""}`} onClick={() => { setBattleMode("create"); setBattleMsg(""); }}>创建房间</button>
                  <button className={`seg-btn ${battleMode === "join" ? "active" : ""}`} onClick={() => { setBattleMode("join"); setBattleMsg(""); }}>加入房间</button>
                </div>
                {battleMode === "create" ? (
                  <div className="form-stack">
                    {battleGame !== "chess" && (
                      <>
                        <div className="field">
                          <span>选你的身份</span>
                          <div className="role-pick-row">
                            <button
                              type="button"
                              className={`role-pick-btn ${hostRole === "police" ? "active" : ""}`}
                              onClick={() => setHostRole("police")}
                            >
                              <strong>我来抓你！</strong>
                              <span>当警察 · 追好友</span>
                            </button>
                            <button
                              type="button"
                              className={`role-pick-btn ${hostRole === "thief" ? "active" : ""}`}
                              onClick={() => setHostRole("thief")}
                            >
                              <strong>快来抓我！</strong>
                              <span>当小偷 · 先跑 10 字</span>
                            </button>
                          </div>
                        </div>
                        <label className="field">
                          <span>练习关卡</span>
                          <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                            <option value="1">1 基准键</option>
                            <option value="2">2 上排</option>
                            <option value="3">3 下排</option>
                            <option value="4">4 字母</option>
                            <option value="5">5 单词</option>
                            <option value="6">6 句子</option>
                            <option value="7">7 数字</option>
                            <option value="8">8 符号</option>
                            <option value="9">9 组合键</option>
                          </select>
                        </label>
                      </>
                    )}
                    <button className="btn battle" onClick={createRoom}>创建房间</button>
                  </div>
                ) : (
                  <div className="form-stack">
                    <label className="field">
                      <span>输入好友的房间号</span>
                      <input type="text" maxLength={4} placeholder="4 位房间号" value={roomCode} onChange={(e) => setRoomCode(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") joinRoom(); }} />
                    </label>
                    <button className="btn battle" onClick={joinRoom}>进入房间</button>
                  </div>
                )}
                {battleMsg && <div className={`msg-box ${battleOk ? "ok" : ""}`}>{battleMsg}</div>}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </div>
  );
}
