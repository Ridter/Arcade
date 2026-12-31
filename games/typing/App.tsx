import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Toaster, toast } from "sonner";
import {
  ArrowLeftRight,
  Award,
  CheckSquare,
  Coins,
  Flame,
  Hand,
  Home,
  Mic,
  Music,
  Share2,
  ShoppingBag,
  User,
  Volume2
} from "lucide-react";
import { shareBattleInvite } from "../../shared/share.js";
import {
  fetchLeaderboard,
  registerArcadePWA
} from "../../shared/arcade-sdk.js";
import { useAuthForm } from "../../src/shared/useAuthForm";
import { COURSES } from "./data.js";
import { createTypingEngine } from "./engine.js";
import { isCourseUnlocked } from "./save.js";
import KeyboardView from "./KeyboardView";
import TypingModals from "./Modals";
import TouchGate from "./TouchGate";

type View = ReturnType<ReturnType<typeof createTypingEngine>["getView"]>;
type Modal = "shop" | "quest" | "account" | "record" | null;

const SPEEDS = [
  { id: "easy", label: "慢" },
  { id: "normal", label: "普通" },
  { id: "fast", label: "快" },
  { id: "insane", label: "很快" }
];

const MAP_OPTIONS = [
  { id: "auto", label: "自动" },
  { id: "playground", label: "操场" },
  { id: "beach", label: "海滨" },
  { id: "night", label: "夜路" },
  { id: "desert", label: "峡谷" },
  { id: "snow", label: "冰雪" },
  { id: "future", label: "高架" }
];

function stars(count: number) {
  return [1, 2, 3].map((i) => <span key={i} className={i <= count ? "lit" : ""}>★</span>);
}

function detectTouchOnly() {
  if (typeof window === "undefined") return { blocked: false, isPhone: false };
  const isPhone = window.innerWidth <= 680;
  const coarseOnly = window.matchMedia?.("(pointer: coarse) and (hover: none)")?.matches ?? false;
  return { blocked: isPhone || (coarseOnly && window.innerWidth <= 1024), isPhone };
}

export default function App() {
  const stageRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const comboRef = useRef<HTMLElement>(null);
  const engineRef = useRef<ReturnType<typeof createTypingEngine> | null>(null);

  const [device, setDevice] = useState(detectTouchOnly);
  const [keyboardBypass, setKeyboardBypass] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [shopTab, setShopTab] = useState("hat");
  const [accountTab, setAccountTab] = useState<"profile" | "leaderboard">("profile");
  const [lb, setLb] = useState<any[] | null>(null);
  const [lbError, setLbError] = useState("");
  const [wrong, setWrong] = useState(false);
  const auth = useAuthForm();

  const showGate = device.blocked && !keyboardBypass;

  useEffect(() => {
    const onResize = () => setDevice(detectTouchOnly());
    const onHardwareKey = (e: KeyboardEvent) => {
      if (!device.isPhone && e.key && e.key.length === 1) setKeyboardBypass(true);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onHardwareKey);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onHardwareKey);
    };
  }, [device.isPhone]);

  useEffect(() => {
    registerArcadePWA("/sw.js");
  }, []);

  useEffect(() => {
    if (showGate) return;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const engine = createTypingEngine({
      canvas,
      stage,
      onChange: setView,
      onEvent: (ev: { type: string; title: string }) => {
        if (ev.type === "milestone") toast.success(ev.title, { duration: 1800 });
        else if (ev.type === "buy") toast.success(ev.title, { duration: 2200 });
        else if (ev.type === "equip") toast(ev.title, { duration: 1600 });
      },
      comboEl: () => comboRef.current
    });
    engineRef.current = engine;
    engine.start();
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [showGate]);

  useEffect(() => {
    engineRef.current?.setUiLocked(!!modal);
  }, [modal]);

  useEffect(() => {
    if (!view?.ui.wrongFlash) return;
    setWrong(true);
    const timer = window.setTimeout(() => setWrong(false), 180);
    return () => clearTimeout(timer);
  }, [view?.ui.wrongFlash]);

  async function openAccount() {
    setModal("account");
    auth.setPrompt("", false);
    if (!view?.cloudSession) auth.loadCaptcha();
  }

  async function submitAuth() {
    const res = await auth.runSubmit(
      (params) =>
        engineRef.current?.login({
          ...params,
          gameId: "typing",
          initialSave: params.action === "register" ? view?.save : null
        }),
      (mode) => (mode === "register" ? "注册好了" : "欢迎回来")
    );
    if (!res) return;
    toast.success(auth.authMode === "register" ? "注册成功！" : "欢迎回来！");
    if (view?.battle?.active) setModal(null);
  }

  async function loadBoard() {
    setLb(null);
    setLbError("正在读取排行榜...");
    try {
      const data = await fetchLeaderboard("typing");
      if (!data?.ok) { setLbError(data?.error || "排行榜暂时打不开"); return; }
      if (!data.list?.length) { setLbError("还没有人上榜"); return; }
      setLb(data.list);
      setLbError("");
    } catch (_) {
      setLbError("排行榜暂时打不开");
    }
  }

  if (showGate) {
    return (
      <>
        <TouchGate isPhone={device.isPhone} onContinueWithKeyboard={() => setKeyboardBypass(true)} />
        <Toaster position="top-center" richColors />
      </>
    );
  }

  const engine = engineRef.current;
  const playing = view?.phase === "playing";
  const fever = playing && (view?.combo || 0) >= 10;
  const focus = playing && view.save.cfg.hints ? view.course.focusCodes : null;
  const impactClass = view?.ui.impact === "strong" ? "impact-strong" : view?.ui.impact ? "impact" : "";

  return (
    <>
      <Toaster position="top-center" richColors />
      <div className={`cabinet ${impactClass} ${fever ? "fever" : ""}`}>
        {view && (
          <header className="topbar">
            <div className="title-plate" title="回到选关" onClick={() => engine?.backToMenu()}>
              <a className="tbtn icon-btn" href="../../" style={{ textDecoration: "none" }} title="返回首页" onClick={(e) => e.stopPropagation()}>
                <Home size={14} />首页
              </a>
              <span className="siren-light red"></span>
              <span className="siren-light blue"></span>
              <h1>键盘大追捕</h1>
              <span className="badge-tag">{view.rankName || "见习小警官"}</span>
            </div>
            <div className="status-strip">
              <button className="stat-box coin-box" onClick={() => setModal("shop")}>
                <Coins size={15} className="accent-gold" />
                <strong className="stat-v accent-gold">{view.coins}</strong>
                <span className="stat-k">金币</span>
              </button>
              <div className="stat-box"><span className="stat-k">地图</span><strong className="stat-v">{view.mapName}</strong></div>
              <div className="stat-box"><span className="stat-k">载具</span><strong className="stat-v">{view.vehicle}</strong></div>
              <div className={`stat-box ${fever ? "combo-hot" : ""}`}>
                {fever && <Flame size={14} className="accent-orange" />}
                <span className="stat-k">连击</span>
                <strong className="stat-v accent-orange" ref={comboRef}>{view.combo}</strong>
              </div>
              <div className="stat-box"><span className="stat-k">速度</span><strong className="stat-v accent-blue">{view.cpm} 字/分</strong></div>
              <div className="stat-box"><span className="stat-k">正确率</span><strong className="stat-v accent-green">{view.acc}%</strong></div>
            </div>
            <div className="tool-buttons">
              <button className={`tbtn icon-btn account-btn ${view.cloudSession ? "logged-in" : ""}`} onClick={openAccount}>
                <User size={13} />{view.cloudSession?.nickname || "登录"}
              </button>
              <button className={`tbtn icon-btn quest-btn ${view.questDone >= view.questTotal ? "all-done" : ""}`} onClick={() => setModal("quest")}>
                <CheckSquare size={13} />任务 {view.questDone}/{view.questTotal}
              </button>
              <button className="tbtn icon-btn shop-btn" onClick={() => setModal("shop")}>
                <ShoppingBag size={13} />商店<span className={`shop-dot ${view.shopDot ? "" : "hidden"}`}></span>
              </button>
              <button className={`tbtn icon-btn ${view.save.cfg.bgm ? "active" : ""}`} onClick={() => engine?.toggleCfg("bgm")}><Music size={13} />音乐</button>
              <button className={`tbtn icon-btn ${view.save.cfg.sfx ? "active" : ""}`} onClick={() => engine?.toggleCfg("sfx")}><Volume2 size={13} />音效</button>
              <button className={`tbtn icon-btn ${view.save.cfg.voice ? "active" : ""}`} onClick={() => engine?.toggleCfg("voice")}><Mic size={13} />朗读</button>
              <button className={`tbtn icon-btn ${view.save.cfg.hints ? "active" : ""}`} onClick={() => engine?.toggleCfg("hints")}><Hand size={13} />指法</button>
              <button className="tbtn icon-btn" onClick={() => setModal("record")}><Award size={13} />记录</button>
            </div>
          </header>
        )}

        {view && <div className={`caps-warn ${view.ui.capsLock ? "" : "hidden"}`}>请关掉 Caps Lock</div>}

        <section className="stage-frame" ref={stageRef} id="stage-frame">
          <canvas ref={canvasRef} id="game-canvas" />
          {view && view.phase === "menu" && (
            <div className="overlay menu-overlay">
              <div className="menu-panel">
                <div className="menu-header"><h2>选关</h2></div>
                <div className="menu-controls-row">
                  <div className="option-group">
                    <span className="group-label">角色</span>
                    <div className="seg-btns">
                      <button className={`seg-btn ${view.role === "police" ? "active" : ""}`} onClick={() => engine?.setRole("police")}>警察</button>
                      <button className={`seg-btn ${view.role === "thief" ? "active" : ""}`} onClick={() => engine?.setRole("thief")}>小偷</button>
                    </div>
                  </div>
                  <div className="option-group">
                    <span className="group-label">速度</span>
                    <div className="seg-btns">
                      {SPEEDS.map((s) => (
                        <button key={s.id} className={`seg-btn ${s.id === "insane" ? "insane-btn" : ""} ${view.speedKey === s.id ? "active" : ""}`} onClick={() => engine?.setSpeed(s.id)}>{s.label}</button>
                      ))}
                    </div>
                  </div>
                  <div className="option-group map-group">
                    <span className="group-label">地图</span>
                    <div className="seg-btns">
                      {MAP_OPTIONS.map((m) => (
                        <button key={m.id} className={`seg-btn ${view.mapChoice === m.id ? "active" : ""}`} onClick={() => engine?.setMap(m.id)}>{m.label}</button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="option-group">
                  <div className="course-grid">
                    {COURSES.map((c) => {
                      const unlocked = isCourseUnlocked(view.save, c.id);
                      const starCount = view.save.courseStars[c.id] || 0;
                      return (
                        <button key={c.id} className={`course-card map-${c.mapId}${unlocked ? "" : " locked"}`} disabled={!unlocked} onMouseEnter={() => engine?.previewCourse(c)} onClick={() => engine?.startGame(c.id)}>
                          <div className="course-top">
                            <span>{c.id} {c.name}</span>
                            <span className="course-stars">{unlocked ? stars(starCount) : "未解锁"}</span>
                          </div>
                          <div className="course-keys">{c.keysLabel}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {view && view.phase === "battle" && (
            view.battle.room?.status === "racing" ? (
              <div className="overlay battle-countdown-overlay">
                <div className="battle-countdown-box">
                  <div className="battle-countdown-role">
                    {view.battle.myRole === "police" ? "你是警察 · 追上好友！" : `你是小偷 · 跑完 ${view.battle.thiefGoal} 字逃脱！`}
                  </div>
                  <div className="battle-countdown-num">{view.battle.countdown > 0 ? view.battle.countdown : "GO!"}</div>
                </div>
              </div>
            ) : (
              <div className="overlay battle-overlay">
                <div className="battle-panel">
                  {(() => {
                    const room = view.battle.room;
                    const isHost = !!room && room.hostId === room.meId;
                    const hasGuest = !!room?.guestId;
                    const courseObj = COURSES.find((c) => c.id === (room?.courseId || 1));
                    const policeRacer = (room?.racers || []).find((r: any) => r.role === "police");
                    const thiefRacer = (room?.racers || []).find((r: any) => r.role === "thief");
                    const hostCallout = room?.hostRole === "thief" ? "快来抓我！" : "我来抓你！";

                    if (!view.cloudSession) {
                      return (
                        <>
                          <div className="battle-code-label">追捕房间 · {view.battle.code}</div>
                          <h2 className="battle-title">好友喊你来追捕！</h2>
                          <p className="battle-status">{view.battle.statusText}</p>
                          <button className="action-btn primary" onClick={() => { setModal("account"); auth.loadCaptcha(); }}>先登录再进入</button>
                          <button className="action-btn secondary" onClick={() => engine?.backToMenu()}>返回大厅</button>
                        </>
                      );
                    }

                    if (!hasGuest) {
                      return (
                        <>
                          <div className="battle-code-label">房间号 · {courseObj ? `${courseObj.id} ${courseObj.name}` : "键盘追捕"}</div>
                          <div className="battle-code">{view.battle.code}</div>
                          <div className="battle-callout">{hostCallout}</div>
                          <p className="battle-status">
                            {view.battle.myRole === "police"
                              ? "你当警察，发链接叫好友来当小偷"
                              : "你当小偷先跑 10 字，发链接叫好友来抓你"}
                          </p>
                          <button className="action-btn primary" onClick={async () => {
                            const result = await shareBattleInvite("typing", view.battle.code);
                            if (result === "copied") toast.success("邀请链接已复制，发给好友吧");
                            else if (result === "failed") toast.error("复制失败，可以把房间号 " + view.battle.code + " 发给好友");
                          }}><Share2 size={15} />复制邀请链接</button>
                          <div className="battle-btn-row">
                            {isHost && (
                              <button className="action-btn secondary" onClick={() => engine?.swapBattleRole()}>
                                <ArrowLeftRight size={14} />换个身份
                              </button>
                            )}
                            <button className="action-btn secondary" onClick={() => engine?.backToMenu()}>退出房间</button>
                          </div>
                        </>
                      );
                    }

                    return (
                      <>
                        <div className="battle-code-label">房间 {view.battle.code} · {courseObj ? `${courseObj.id} ${courseObj.name}` : "键盘追捕"}</div>
                        <h2 className="battle-title">准备一追一抓！</h2>
                        <div className="battle-vs">
                          <div className={`battle-side police ${policeRacer?.id === room?.meId ? "me" : ""}`}>
                            <span className="battle-role-tag">警察 · 追击</span>
                            <strong>{policeRacer?.nickname || "等待中"}</strong>
                            <span className="battle-side-tip">{policeRacer?.id === room?.meId ? "（我）追平即抓获" : "从起点追击"}</span>
                          </div>
                          <div className="battle-vs-badge">VS</div>
                          <div className={`battle-side thief ${thiefRacer?.id === room?.meId ? "me" : ""}`}>
                            <span className="battle-role-tag">小偷 · 逃跑</span>
                            <strong>{thiefRacer?.nickname || "等待中"}</strong>
                            <span className="battle-side-tip">{thiefRacer?.id === room?.meId ? `（我）先跑 ${view.battle.chaseLead} 字` : `先跑 ${view.battle.chaseLead} 字`}</span>
                          </div>
                        </div>
                        <p className="battle-status">{view.battle.statusText}</p>
                        {isHost ? (
                          <>
                            <button className="action-btn primary" onClick={() => engine?.startBattle()}>开始追捕！</button>
                            <div className="battle-btn-row">
                              <button className="action-btn secondary" onClick={() => engine?.swapBattleRole()}>
                                <ArrowLeftRight size={14} />互换角色
                              </button>
                              <button className="action-btn secondary" onClick={() => engine?.backToMenu()}>退出房间</button>
                            </div>
                          </>
                        ) : (
                          <button className="action-btn secondary" onClick={() => engine?.backToMenu()}>退出房间</button>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            )
          )}

          {view && playing && view.battle.active && (
            <div className="battle-hud">
              <div className={`battle-hud-pill police ${view.battle.myRole === "police" ? "me" : ""}`}>
                警 · {view.battle.policeName} <span>{view.battle.policeIdx}</span>
              </div>
              <div className={`battle-hud-gap ${view.battle.gap <= 4 ? "danger" : ""}`}>
                {view.battle.gap <= 3 ? `只差 ${view.battle.gap} 字！` : `相距 ${view.battle.gap} 字`}
              </div>
              <div className={`battle-hud-pill thief ${view.battle.myRole === "thief" ? "me" : ""}`}>
                偷 · {view.battle.thiefName} <span>剩 {view.battle.thiefLeft} 字</span>
              </div>
            </div>
          )}

          {view && view.ui.showResult && view.ui.result && (
            <div className="overlay result-overlay">
              <motion.div className="result-panel" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                <div className={`result-stamp ${view.ui.result.playerWon ? "" : "lose"}`}>{view.ui.result.stampText}</div>
                <div className="res-stars">{stars(view.ui.result.stars)}</div>
                <h2>{view.ui.result.title}</h2>
                <p className="result-sub">{view.ui.result.reasonText}</p>
                <div className="reward-banner">{view.ui.result.rewardMsg}</div>
                <div className="result-grid">
                  <div className="r-item"><span>打字速度</span><strong>{view.ui.result.cpm} 字/分</strong></div>
                  <div className="r-item"><span>正确率</span><strong>{view.ui.result.acc}%</strong></div>
                  <div className="r-item"><span>最高连击</span><strong>{view.ui.result.combo}</strong></div>
                  <div className="r-item"><span>耗时</span><strong>{view.ui.result.sec} 秒</strong></div>
                </div>
                {view.battle.active ? (
                  <>
                    {view.battle.room?.hostId !== view.battle.room?.meId && (
                      <p className="battle-wait-next">等房主点击下一局，不用退房间哦</p>
                    )}
                    <div className="result-actions">
                      {view.battle.room?.hostId === view.battle.room?.meId && (
                        <>
                          <button className="action-btn primary" onClick={() => engine?.rematchBattle(true)}>攻守互换 · 再来一局</button>
                          <button className="action-btn go" onClick={() => engine?.rematchBattle(false)}>再追一局</button>
                        </>
                      )}
                      <button className="action-btn secondary" onClick={() => engine?.backToMenu()}>退出房间</button>
                    </div>
                  </>
                ) : (
                  <div className="result-actions">
                    <button className="action-btn secondary" onClick={() => engine?.backToMenu()}>换一关</button>
                    <button className="action-btn shop-go" onClick={() => setModal("shop")}>换装备</button>
                    <button className="action-btn primary" onClick={() => engine?.retry()}>再来一局</button>
                    {view.ui.result.hasNext && <button className="action-btn go" onClick={() => engine?.nextCourse()}>下一关</button>}
                  </div>
                )}
              </motion.div>
            </div>
          )}
        </section>

        {view && (
          <section className="typing-bar">
            <div className="typing-left">
              <span className="course-pill">{view.courseLabel}</span>
              <span className="meaning-pill">{view.meaning}</span>
            </div>
            <div className="tape-window" aria-label="待输入文字">
              <div className="tape-track">
                {view.tape.map((item, i) => (
                  <span key={i} className={`t-char ${item.space ? "space-char" : ""} ${item.done ? "done" : ""} ${item.current ? "current" : ""} ${item.current && wrong ? "wrong" : ""}`}>{item.ch}</span>
                ))}
              </div>
            </div>
            <div className="typing-right">
              <span className="finger-badge">{view.ui.fingerTip}</span>
              <button className="mini-stop" onClick={() => engine?.backToMenu()}>返回</button>
            </div>
          </section>
        )}

        {view && (
          <KeyboardView
            hintsOn={view.save.cfg.hints}
            focusCodes={focus}
            targetCode={view.ui.targetCode}
            shiftCode={view.ui.shiftCode}
            activeFingers={view.ui.activeFingers}
            flash={view.ui.flash}
          />
        )}
      </div>

      {view && modal && (
        <TypingModals
          modal={modal}
          view={view}
          engine={engine}
          shopTab={shopTab}
          setShopTab={setShopTab}
          accountTab={accountTab}
          setAccountTab={setAccountTab}
          auth={auth}
          lb={lb}
          lbError={lbError}
          submitAuth={submitAuth}
          loadBoard={loadBoard}
          onClose={() => setModal(null)}
        />
      )}
    </>
  );
}
