import {
  authPlayer,
  loadCloudSession,
  saveCloudSession as persistCloudSession,
  fetchCloudSave,
  pushCloudSave,
  battleRequest,
  fetchBattle
} from "../../shared/arcade-sdk.js";
import { typingSfx, unlockAudio } from "../../shared/fx/audio.js";
import { celebrateWin, sparkleFromElement } from "../../shared/fx/celebrate.js";
import { mulberry32 } from "../../shared/prng.js";
import {
  BATTLE_LEN,
  COURSES,
  FINGER_NAMES,
  GAME_ID,
  MAPS,
  RIVAL_SPEEDS,
  SPEED_COIN_MUL,
  STAR_CHEST_REWARDS,
  SYMBOL_TIPS,
  TRACK_UNITS,
  buildCharMaps
} from "./data.js";
import {
  calcSaveScore,
  courseById,
  defaultSave,
  getCloudSummary,
  getRankName,
  getTodayQuests,
  hasAffordableShopItem,
  isCourseUnlocked,
  isItemReqMet,
  loadSave,
  normalizeSave,
  persistSave,
  unlockBadge,
  updateDailyQuestsAfterRound
} from "./save.js";

const { CHAR_MAP, CODE_MAP } = buildCharMaps();

export function createTypingEngine({ canvas, stage, onChange, onEvent, comboEl }) {
  const ctx = canvas.getContext("2d");
  let save = loadSave();
  let cloudSession = loadCloudSession();
  let cloudSyncStatus = cloudSession ? "已登录，等待同步" : "未登录";
  let cloudSyncTimer = null;
  let flashTimer = null;
  let impactTimer = null;
  let resultTimer = null;
  let raf = 0;
  let lastTs = performance.now();
  let uiLocked = false;
  const battleCodeParam = String(new URLSearchParams(location.search).get("battle") || "").trim().toUpperCase();
  const hasValidBattleCode = /^[A-Z0-9]{4}$/.test(battleCodeParam);
  const DEFAULT_CHASE_LEAD = 10;
  const battle = {
    active: hasValidBattleCode,
    code: hasValidBattleCode ? battleCodeParam : "",
    seed: 1,
    roundNo: 1,
    startedRoundNo: 0,
    finishedRoundNo: 0,
    clockOffset: 0,
    countdown: 0,
    countdownTimer: null,
    pollTimer: null,
    pollMs: 500,
    reportInflight: false,
    reportQueued: false,
    myRole: "police",
    foeRole: "thief",
    foeTapeIdx: 0,
    foeName: "好友",
    battleLen: BATTLE_LEN,
    chaseLead: DEFAULT_CHASE_LEAD,
    thiefGoal: BATTLE_LEN - DEFAULT_CHASE_LEAD,
    rng: null,
    room: null,
    statusText: "把邀请链接发给好友"
  };
  const ui = {
    fingerTip: "F",
    targetCode: "",
    shiftCode: "",
    activeFingers: [],
    flash: null,
    wrongFlash: 0,
    impact: "",
    showResult: false,
    result: null,
    capsLock: false
  };

  function emit() {
    onChange?.(getView());
  }

  function rand() {
    return battle.active && battle.rng ? battle.rng() : Math.random();
  }

  function writeSave(immediate = false) {
    persistSave(save);
    pushSaveToCloud(immediate);
    emit();
  }

  function pushSaveToCloud(immediate = false) {
    if (!cloudSession) return;
    const doSend = () => {
      cloudSyncTimer = null;
      const curSession = cloudSession;
      if (!curSession) return;
      pushCloudSave(curSession, GAME_ID, save, getCloudSummary(save), false)
        .then(() => {
          cloudSyncStatus = `已自动同步 (${new Date().toLocaleTimeString("zh-CN", { hour12: false })})`;
          emit();
        })
        .catch((err) => {
          cloudSyncStatus = err?.message ? `同步异常：${err.message}` : "离线模式（联网后自动同步）";
          emit();
        });
    };
    if (immediate) {
      if (cloudSyncTimer) { clearTimeout(cloudSyncTimer); cloudSyncTimer = null; }
      doSend();
    } else if (!cloudSyncTimer) {
      cloudSyncTimer = setTimeout(doSend, 900);
    }
  }

  async function syncWithCloudNow() {
    if (!cloudSession) return false;
    try {
      const data = await fetchCloudSave(cloudSession, GAME_ID);
      if (!data) return false;
      const remoteNorm = normalizeSave(data.save || {});
      if (calcSaveScore(remoteNorm) >= calcSaveScore(save)) {
        save = remoteNorm;
        persistSave(save);
      } else {
        pushSaveToCloud(true);
      }
      cloudSyncStatus = `已同步到云端 (${new Date().toLocaleTimeString("zh-CN", { hour12: false })})`;
      emit();
      return true;
    } catch (err) {
      cloudSyncStatus = err?.message || "当前离线（本地进度已保存）";
      emit();
      return false;
    }
  }

// ==================== 音频引擎 ====================
let actx = null;
let bgmTimer = null;
let bgmStep = 0;

function initAudio() {
  if (!actx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (C) actx = new C();
  }
  if (actx && actx.state === "suspended") actx.resume();
}

function tone(freq, dur, type = "square", vol = 0.08, slideTo = null, delay = 0) {
  if (!actx) return;
  const t0 = actx.currentTime + delay;
  const osc = actx.createOscillator();
  const g = actx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g);
  g.connect(actx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.01);
}

const BGM_BASS = [130.8, 130.8, 164.8, 196.0, 146.8, 146.8, 174.6, 196.0];
const BGM_LEAD = [523.3, 0, 659.3, 587.3, 523.3, 392.0, 440.0, 493.9, 523.3, 0, 659.3, 784.0, 659.3, 587.3, 523.3, 0];

function startBgm() {
  stopBgm();
  if (!save.cfg.bgm) return;
  initAudio();
  bgmStep = 0;
  bgmTimer = setInterval(() => {
    if (!save.cfg.bgm || game.phase !== "playing") return;
    const b = BGM_BASS[bgmStep % BGM_BASS.length];
    const l = BGM_LEAD[bgmStep % BGM_LEAD.length];
    tone(b, 0.14, "triangle", 0.045);
    if (l > 0) tone(l, 0.11, "square", 0.022);
    bgmStep++;
  }, 185);
}

function stopBgm() {
  if (bgmTimer) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
}

function punchCabinet(strong = false) {
  ui.impact = strong ? "strong" : "soft";
  emit();
  if (impactTimer) clearTimeout(impactTimer);
  impactTimer = setTimeout(() => { ui.impact = ""; impactTimer = null; emit(); }, strong ? 220 : 160);
}

const sfx = {
  hit(combo) {
    unlockAudio();
    typingSfx.hit(combo, save.cfg.sfx);
  },
  coin() {
    unlockAudio();
    typingSfx.coin(save.cfg.sfx);
  },
  turbo() {
    unlockAudio();
    typingSfx.turbo(save.cfg.sfx);
  },
  boxOpen() {
    unlockAudio();
    typingSfx.boxOpen(save.cfg.sfx);
  },
  freeze() {
    unlockAudio();
    typingSfx.freeze(save.cfg.sfx);
  },
  bikeBell() {
    unlockAudio();
    typingSfx.bikeBell(save.cfg.sfx);
  },
  siren() {
    unlockAudio();
    typingSfx.siren(save.cfg.sfx);
  },
  heli() {
    unlockAudio();
    typingSfx.heli(save.cfg.sfx);
  },
  slip() {
    unlockAudio();
    typingSfx.slip(save.cfg.sfx);
  },
  buy() {
    unlockAudio();
    typingSfx.buy(save.cfg.sfx);
  },
  win() {
    unlockAudio();
    typingSfx.win(save.cfg.sfx);
  },
  lose() {
    unlockAudio();
    typingSfx.lose(save.cfg.sfx);
  }
};

function speakWord(txt) {
  if (!save.cfg.voice || !("speechSynthesis" in window)) return;
  if (!/^[a-zA-Z0-9]+$/.test(txt)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt.toLowerCase());
    u.lang = "en-US";
    u.rate = 0.92;
    u.pitch = 1.1;
    window.speechSynthesis.speak(u);
  } catch (_) {}
}

// ==================== 6 大超长赛道几何引擎 ====================
function getWorldW(mapId, W) {
  return W * (MAPS[mapId]?.worldMul || 1);
}

function rawTrackPos(mapId, t, W, H) {
  const worldW = getWorldW(mapId, W);
  const padX = Math.max(68, W * 0.075);
  const topSafe = 58;
  const botSafe = H - 24;
  const usableH = botSafe - topSafe;

  if (mapId === "playground") {
    // 操场大椭圆跑道（3 整圈逆时针追捕！）
    const cx = W * 0.5;
    const cy = topSafe + usableH * 0.54;
    const rx = Math.min(W * 0.40, W / 2 - padX);
    const ry = usableH * 0.37;
    const a = Math.PI * 0.68 - t * Math.PI * 2 * 3;
    return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
  }

  if (mapId === "snow") {
    // 冰雪 8 字形立体回环（3 整圈 ∞ 字追捕！）
    const cx = W * 0.5;
    const cy = topSafe + usableH * 0.56;
    const rx = Math.min(W * 0.40, W / 2 - padX);
    const ry = usableH * 0.33;
    const a = -Math.PI * 0.5 + t * Math.PI * 2 * 3;
    return {
      x: cx + Math.sin(a) * rx,
      y: cy + Math.sin(a * 2) * ry
    };
  }

  if (mapId === "beach") {
    // 2.6 倍超长海滨波浪跨海大桥（6 个大波浪起伏！）
    const x = padX + (worldW - padX * 2) * t;
    const y = topSafe + usableH * 0.65 + Math.sin(t * Math.PI * 6.5) * (usableH * 0.22);
    return { x, y };
  }

  if (mapId === "night") {
    // 2.5 倍超长霓虹盘山高架公路（连续急升急降大弯道！）
    const x = padX + (worldW - padX * 2) * t;
    const y = topSafe + usableH * 0.58 + Math.sin(t * Math.PI * 5.2) * (usableH * 0.26) + Math.cos(t * Math.PI * 2.5) * (usableH * 0.08);
    return { x, y: Math.max(topSafe + 34, Math.min(botSafe - 16, y)) };
  }

  if (mapId === "desert") {
    // 2.6 倍超长西部大峡谷蜿蜒 S 弯公路
    const x = padX + (worldW - padX * 2) * t;
    const y = topSafe + usableH * 0.57 + Math.sin(t * Math.PI * 5.0 - 0.6) * (usableH * 0.28);
    return { x, y };
  }

  // future：2.6 倍超长未来科幻高低起伏高架
  const x = padX + (worldW - padX * 2) * t;
  const y = topSafe + usableH * 0.60 - Math.sin(t * Math.PI * 6.0) * (usableH * 0.23);
  return { x, y };
}

function sampleTrack(mapId, t, W, H) {
  const eps = 0.0014;
  const p1 = rawTrackPos(mapId, Math.max(0, Math.min(1, t)), W, H);
  const p2 = rawTrackPos(mapId, Math.max(0, Math.min(1, t + eps)), W, H);
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const facing = dx >= -0.05 ? 1 : -1;
  let tilt = Math.atan2(dy, Math.abs(dx) + 0.001);
  tilt = Math.max(-0.40, Math.min(0.40, tilt));
  return { x: p1.x, y: p1.y, facing, tilt };
}

// ==================== 游戏状态 ====================
const game = {
  phase: "menu",
  role: "police",
  speedKey: "easy",
  mapChoice: "auto",
  activeMap: "playground",
  course: COURSES[0],

  police: { pos: 60, v: 0, vehicle: 0, stumble: 0, frozen: 0, slowed: 0, anim: 0 },
  thief:  { pos: 380, v: 0, vehicle: 0, stumble: 0, frozen: 0, slowed: 0, anim: 0 },
  camX: 0,
  shake: 0,
  demoT: 0,
  turboTimer: 0,
  magnetTimer: 0,
  roundCoins: 0,
  trackCoins: 0,
  reachedHeli: false,
  heliBonusClaimed: false,

  tape: [],
  tapeIdx: 0,
  hits: 0,
  misses: 0,
  combo: 0,
  maxCombo: 0,
  startTime: 0,

  pickups: [],  // { id, type: 'coin'|'turbo'|'box', pos, taken, bob }
  dust: [],
  bananas: [],
  popups: [],
  confetti: [],
  clouds: Array.from({ length: 14 }, (_, i) => ({
    x: i * 240 + 40,
    y: 36 + (i % 3) * 26,
    s: 0.72 + (i % 3) * 0.22
  })),
  snowflakes: Array.from({ length: 65 }, () => ({
    x: Math.random() * 1600,
    y: Math.random() * 520,
    r: 2 + Math.random() * 2.8,
    vx: -16 - Math.random() * 18,
    vy: 32 + Math.random() * 42
  })),
  nightStars: Array.from({ length: 85 }, () => ({
    x: Math.random() * 3400,
    y: Math.random() * 190,
    r: 1 + Math.random() * 1.8,
    p: Math.random() * 6.28
  })),
  monorailX: 1100,
  viewW: 1200,
  viewH: 400,
  dpr: 1
};

function syncCanvasSize() {
  const w = Math.max(320, Math.floor(stage.clientWidth));
  const h = Math.max(240, Math.floor(stage.clientHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.floor(w * dpr);
  const targetH = Math.floor(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH || game.dpr !== dpr) {
    canvas.width = targetW;
    canvas.height = targetH;
    game.viewW = w;
    game.viewH = h;
    game.dpr = dpr;
  }
}

// ==================== 打字卷轴与指法高亮 ====================
function refillTape(minRemain = 26) {
  const c = game.course;
  while (game.tape.length - game.tapeIdx < minRemain) {
    if (c.type === "words" || c.type === "sentences") {
      const pick = c.pool[Math.floor(rand() * c.pool.length)];
      const text = c.type === "sentences" ? pick.s : pick.w;
      const meaning = c.type === "sentences" ? pick.m : `${pick.w} = ${pick.m}`;
      for (let i = 0; i < text.length; i++) {
        game.tape.push({
          ch: text[i],
          wordText: text,
          wordMeaning: meaning,
          isWordStart: i === 0
        });
      }
      game.tape.push({
        ch: " ",
        wordText: "",
        wordMeaning: c.type === "sentences" ? "按空格进入下一句" : "按空格进入下一个单词",
        isWordStart: false
      });
    } else {
      const lastCh = game.tape.length ? game.tape[game.tape.length - 1].ch : "";
      let ch = c.pool[Math.floor(rand() * c.pool.length)];
      if (ch === lastCh && c.pool.length > 1) {
        ch = c.pool[Math.floor(rand() * c.pool.length)];
      }
      game.tape.push({
        ch,
        wordText: ch,
        wordMeaning: SYMBOL_TIPS[ch] || "",
        isWordStart: true
      });
    }
  }
}

function renderTape() {
  refillTape(24);
  const cur = game.tape[game.tapeIdx];
  highlightKey(cur ? cur.ch : null);
  emit();
}

function highlightKey(ch) {
  ui.targetCode = "";
  ui.shiftCode = "";
  ui.activeFingers = [];
  ui.fingerTip = "F";
  if (!ch) return;
  const info = CHAR_MAP[ch];
  if (!info) return;
  ui.targetCode = info.code;
  ui.activeFingers = [info.f];
  const fn = FINGER_NAMES[info.f];
  let tip = fn ? `${fn.name} → ${info.disp}` : `按 ${info.disp}`;
  if (info.shift) {
    const shiftCode = fn && fn.hand === "left" ? "ShiftRight" : "ShiftLeft";
    const shiftFinger = shiftCode === "ShiftLeft" ? "lp" : "rp";
    ui.shiftCode = shiftCode;
    ui.activeFingers.push(shiftFinger);
    tip = `Shift + ${tip}`;
  }
  ui.fingerTip = tip;
}

// ==================== 赛道道具生成、启动、输入与结算 ====================
function generateTrackPickups() {
  const list = [];
  let uid = 1;
  // 9 枚稀有闪亮金币，均匀分布在超长赛道上
  for (let pos = 260; pos <= TRACK_UNITS - 180; pos += 290) {
    list.push({ id: uid++, type: "coin", pos: pos + (Math.random() - 0.5) * 30, taken: false, bob: Math.random() * 6.28 });
  }
  // 4 个氮气加速带
  [420, 1080, 1740, 2320].forEach((pos) => {
    list.push({ id: uid++, type: "turbo", pos, taken: false, bob: 0 });
  });
  // 4 个神秘礼盒
  [660, 1340, 1980, 2500].forEach((pos) => {
    list.push({ id: uid++, type: "box", pos, taken: false, bob: Math.random() * 6.28 });
  });
  return list;
}

function getPlayerActor() { return game.role === "police" ? game.police : game.thief; }
function getRivalActor()  { return game.role === "police" ? game.thief : game.police; }
function vehicleLabel(v, role) {
  if (role === "police") return v === 3 ? "直升机" : v === 2 ? "警车" : v === 1 ? "单车" : "步行";
  return v === 3 ? "飞行器" : v === 2 ? "摩托" : v === 1 ? "滑板" : "跑步";
}

function startGame(courseId) {
    if (!battle.active && !isCourseUnlocked(save, courseId)) return;
    ui.showResult = false;
    ui.result = null;
  initAudio();
  game.course = courseById(courseId);
  game.activeMap = game.mapChoice === "auto" ? game.course.mapId : game.mapChoice;
  game.phase = "playing";
  if (battle.active) {
    battle.rng = mulberry32(battle.seed);
    battle.startedRoundNo = battle.roundNo;
    battle.foeTapeIdx = 0;
    battle.countdown = 0;
    game.role = battle.myRole;
    emit();
  }
  const isInsane = game.speedKey === "insane";
  const battleStartX = 70;
  const battleSpan = TRACK_UNITS - 130;
  const initPolicePos = battle.active ? battleStartX : 60;
  const initThiefPos = battle.active
    ? battleStartX + (battle.chaseLead / battle.battleLen) * battleSpan
    : 380;
  game.police = { pos: initPolicePos, v: 0, vehicle: !battle.active && isInsane && game.role === "thief" ? 2 : 0, stumble: 0, frozen: 0, slowed: 0, anim: 0 };
  game.thief  = { pos: initThiefPos, v: 0, vehicle: !battle.active && isInsane && game.role === "police" ? 2 : 0, stumble: 0, frozen: 0, slowed: 0, anim: 0 };
  game.camX = 0;
  game.shake = 0;
  game.turboTimer = 0;
  game.magnetTimer = 0;
  game.roundCoins = 0;
  game.trackCoins = 0;
  game.reachedHeli = false;
  game.heliBonusClaimed = false;
  game.tape = [];
  game.tapeIdx = 0;
  game.hits = 0;
  game.misses = 0;
  game.combo = 0;
  game.maxCombo = 0;
  game.startTime = Date.now();
  game.pickups = generateTrackPickups();
  game.dust = [];
  game.bananas = [];
  game.popups = [];
  game.confetti = [];

  refillTape(28);
  renderTape();
  if (game.tape[0] && game.tape[0].wordText) speakWord(game.tape[0].wordText);

  const pt = sampleTrack(game.activeMap, getPlayerActor().pos / TRACK_UNITS, game.viewW, game.viewH);
  addPopup(
    pt.x,
    pt.y - 54,
    isInsane ? "变态快模式! 手速拉满!!" : (game.role === "police" ? "长途追捕开始!" : "快冲呀!"),
    isInsane ? "#dc2626" : "#2563eb"
  );
  startBgm();
}

function backToMenu() {
  if (battle.active) {
    location.href = "../../";
    return;
  }
  game.phase = "menu";
  stopBgm();
  highlightKey(null);
  emit();
}

function updateHud() { emit(); }

function addPopup(x, y, text, color = "#ef4444") {
  game.popups.push({ x, y, text, color, life: 1.05 });
}

function spawnDustAt(x, y, facing, count = 4, color = "rgba(255,255,255,0.85)") {
  for (let i = 0; i < count; i++) {
    game.dust.push({
      x: x - facing * 12 + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 6,
      vx: -facing * (18 + Math.random() * 24),
      vy: -(8 + Math.random() * 18),
      r: 3.5 + Math.random() * 4.5,
      color,
      life: 1
    });
  }
}

function flashKey(code, cls) {
  ui.flash = { code, cls, until: Date.now() + 160 };
  emit();
  if (flashTimer) clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    if (ui.flash && ui.flash.code === code) ui.flash = null;
    flashTimer = null;
    emit();
  }, 160);
}

function earnCoins(amount) {
  if (amount <= 0) return;
  game.roundCoins += amount;
  save.coins += amount;
  save.totalCoinsEarned += amount;
  if (save.totalCoinsEarned >= 100) unlockBadge(save, "rich_100");
  if (save.totalCoinsEarned >= 1000) unlockBadge(save, "rich_1000");
}

function triggerMysteryBox(p, r, pPt, rPt) {
  sfx.boxOpen();
  game.shake = 5;
  const roll = Math.random();
  if (roll < 0.28) {
    // 冰冻光线！
    r.frozen = 2.8;
    sfx.freeze();
    addPopup(pPt.x, pPt.y - 68, "神秘礼盒：冰冻光线!", "#0284c7");
    addPopup(rPt.x, rPt.y - 58, "冻住了! 好冷呀!", "#0ea5e9");
  } else if (roll < 0.54) {
    // 警犬助阵减速！
    r.slowed = 3.5;
    addPopup(pPt.x, pPt.y - 68, "神秘礼盒：闪电警犬出击!", "#16a34a");
    addPopup(rPt.x, rPt.y - 58, "汪汪! 别咬我裤腿!", "#ea580c");
  } else if (roll < 0.78) {
    // 超级磁铁吸金币
    game.magnetTimer = 5.5;
    addPopup(pPt.x, pPt.y - 68, "神秘礼盒：金币大磁铁!", "#9333ea");
  } else {
    // 金币袋（控制通胀：+3 枚）
    earnCoins(3);
    sfx.coin();
    addPopup(pPt.x, pPt.y - 68, "神秘礼盒：+3 枚小金币!", "#d97706");
  }
  updateHud();
  writeSave();
}

function handleKeyInput(ch, code) {
  if (game.phase !== "playing") return;
  const cur = game.tape[game.tapeIdx];
  if (!cur) return;

  const p = getPlayerActor();
  const r = getRivalActor();
  const pPt = sampleTrack(game.activeMap, p.pos / TRACK_UNITS, game.viewW, game.viewH);
  const rPt = sampleTrack(game.activeMap, r.pos / TRACK_UNITS, game.viewW, game.viewH);

  if (ch === cur.ch) {
    game.hits++;
    game.combo++;
    if (game.combo > game.maxCombo) game.maxCombo = game.combo;
    save.totalKeys++;
    if (game.combo > save.bestCombo) save.bestCombo = game.combo;

    const prevV = p.vehicle;
    if (game.combo >= 20) {
      p.vehicle = 3;
      game.reachedHeli = true;
      unlockBadge(save, "combo_20");
    } else if (game.combo >= 12) {
      p.vehicle = 2;
      unlockBadge(save, "combo_12");
    } else if (game.combo >= 5) {
      p.vehicle = 1;
    }

    if (p.vehicle > prevV) {
      if (p.vehicle === 1) {
        sfx.bikeBell();
        const msg = game.role === "police" ? "5 连击！骑上单车加速！" : "5 连击！踩上滑板飞奔！";
        addPopup(pPt.x, pPt.y - 58, msg, "#16a34a");
        onEvent?.({ type: "milestone", title: msg });
        sparkleFromElement(comboEl?.());
      } else if (p.vehicle === 2) {
        sfx.siren();
        game.shake = 6;
        punchCabinet(false);
        const msg = game.role === "police" ? "12 连击！警车全速出动！" : "12 连击！摩托全速冲刺！";
        addPopup(pPt.x, pPt.y - 64, msg, "#2563eb");
        onEvent?.({ type: "milestone", title: msg });
        sparkleFromElement(comboEl?.());
      } else if (p.vehicle === 3) {
        sfx.heli();
        game.shake = 8;
        punchCabinet(true);
        const msg = game.role === "police" ? "20 连击！超级直升机起飞！" : "20 连击！喷气飞行器起飞！";
        if (!game.heliBonusClaimed) {
          game.heliBonusClaimed = true;
          earnCoins(3);
          addPopup(pPt.x, pPt.y - 72, `${msg} +3金币`, "#9333ea");
          onEvent?.({ type: "milestone", title: `${msg} 奖励 +3 金币` });
        } else {
          addPopup(pPt.x, pPt.y - 72, msg, "#9333ea");
          onEvent?.({ type: "milestone", title: msg });
        }
        sparkleFromElement(comboEl?.());
      }
    } else {
      sfx.hit(game.combo);
      if (game.combo > 0 && game.combo % 10 === 0) {
        punchCabinet(false);
        sparkleFromElement(comboEl?.());
        if (game.combo >= 30) onEvent?.({ type: "milestone", title: `${game.combo} 连击！火力全开！` });
      }
    }

    const boost = p.vehicle === 3 ? 122 : p.vehicle === 2 ? 96 : p.vehicle === 1 ? 74 : 56;
    const maxV = game.speedKey === "insane" ? 285 : 210;
    p.v = Math.min(maxV, Math.max(p.v + boost * 0.62, boost));
    p.stumble = 0;

    spawnDustAt(pPt.x, pPt.y, pPt.facing, p.vehicle >= 2 ? 5 : 3);
    flashKey(code, "hit");

    game.tapeIdx++;
    if (battle.active) {
      const myGoal = game.role === "thief" ? battle.thiefGoal : battle.battleLen;
      if (game.tapeIdx > myGoal) game.tapeIdx = myGoal;
    }
    renderTape();
    if (battle.active) {
      reportBattleProgress();
    }
    const nextItem = game.tape[game.tapeIdx];
    if (nextItem && nextItem.isWordStart && nextItem.wordText) {
      speakWord(nextItem.wordText);
    }

    if (game.thief.pos - game.police.pos < 160 && game.combo % 6 === 0) {
      addPopup(rPt.x, rPt.y - 58, "糟了! 要被追上了!", "#dc2626");
    }

    updateHud();
    writeSave();
  } else {
    game.misses++;
    game.combo = 0;
    save.mistakes[cur.ch] = (save.mistakes[cur.ch] || 0) + 1;
    writeSave();

    if (p.vehicle > 0) p.vehicle--;
    p.stumble = 0.55;
    p.v = Math.min(p.v, 6);
    game.shake = 5;

    game.bananas.push({ pos: p.pos + 12, life: 2.8 });
    addPopup(pPt.x, pPt.y - 56, "哎哟! 踩到香蕉皮!", "#ea580c");
    if (Math.random() < 0.45) {
      addPopup(rPt.x, rPt.y - 56, game.role === "police" ? "嘿嘿~ 追不上!" : "别跑! 站住!", "#475569");
    }

    sfx.slip();
    punchCabinet(true);
    flashKey(code, "miss");
    ui.wrongFlash = Date.now();
      emit();
    updateHud();
  }
}

function finishRound(playerWon, reasonText, stampText) {
  game.phase = playerWon ? "caught" : "escaped";
  stopBgm();

  const sec = Math.max(1, Math.round((Date.now() - game.startTime) / 1000));
  const total = game.hits + game.misses;
  const acc = total ? Math.round((game.hits / total) * 100) : 100;
  const cpm = Math.round((game.hits / sec) * 60);

  let stars = 0;
  let bonusCoins = 0;
  let perfectCoins = 0;
  let starChestCoins = 0;
  let isReviewCourse = false;
  const newBadges = [];

  if (playerWon) {
    sfx.win();
    celebrateWin({ x: 0.5, y: 0.42 });
    punchCabinet(true);
    save.wins++;
    stars = acc >= 94 && game.maxCombo >= 10 ? 3 : acc >= 82 ? 2 : 1;
    const speedMul = SPEED_COIN_MUL[game.speedKey] || 1.0;
    const prevStars = save.courseStars[game.course.id] || 0;
    isReviewCourse = save.clearedCourses.includes(game.course.id) && stars <= prevStars;
    const rawBonus = Math.round((4 + stars * 3) * speedMul);
    bonusCoins = isReviewCourse ? Math.max(3, Math.round(rawBonus * 0.5)) : Math.max(4, rawBonus);
    earnCoins(bonusCoins);

    if (game.misses === 0 && game.hits >= 15) {
      perfectCoins = 5;
      earnCoins(perfectCoins);
    }

    if (!save.clearedCourses.includes(game.course.id)) {
      save.clearedCourses.push(game.course.id);
    }
    save.courseStars[game.course.id] = Math.max(prevStars, stars);

    // 首次集星宝箱（每关 1/2/3 星各领一次）
    const prevClaimed = save.claimedStarChests[game.course.id] || 0;
    if (stars > prevClaimed) {
      for (let s = prevClaimed + 1; s <= stars; s++) {
        starChestCoins += STAR_CHEST_REWARDS[s] || 0;
      }
      save.claimedStarChests[game.course.id] = stars;
      earnCoins(starChestCoins);
    }

    const b1 = unlockBadge(save, "first_win"); if (b1) newBadges.push(b1.name);
    if (game.misses === 0 && game.hits >= 15) {
      const b2 = unlockBadge(save, "perfect"); if (b2) newBadges.push(b2.name);
    }
    if (save.clearedCourses.length >= COURSES.length) {
      const b3 = unlockBadge(save, "all_clear"); if (b3) newBadges.push(b3.name);
    }
    if (game.speedKey === "insane") {
      const b4 = unlockBadge(save, "insane_win"); if (b4) newBadges.push(b4.name);
    }

    const colors = ["#ef4444", "#facc15", "#2563eb", "#16a34a", "#f97316", "#ec4899"];
    for (let i = 0; i < 85; i++) {
      game.confetti.push({
        x: game.viewW * (0.15 + Math.random() * 0.7),
        y: 40 + Math.random() * 90,
        vx: (Math.random() - 0.5) * 300,
        vy: -(90 + Math.random() * 200),
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 10,
        c: colors[i % colors.length],
        w: 8 + Math.random() * 6
      });
    }
  } else {
    sfx.lose();
    // 没追上但认真打了至少 10 个键，给 1 枚鼓励金币
    bonusCoins = game.hits >= 10 ? 1 : 0;
    if (bonusCoins > 0) earnCoins(bonusCoins);
  }

  // 检查每日 3 个小任务并自动发放奖励
  const completedQuests = updateDailyQuestsAfterRound(save, {
    hits: game.hits,
    misses: game.misses,
    acc,
    maxCombo: game.maxCombo,
    playerWon,
    courseId: game.course.id,
    speedKey: game.speedKey
  });
  let questCoins = 0;
  for (const q of completedQuests) questCoins += q.reward;
  if (questCoins > 0) earnCoins(questCoins);

  writeSave(true);

  const parts = [];
  if (playerWon) parts.push(`${isReviewCourse ? "复习破案" : "破案奖励"} +${bonusCoins}`);
  else if (bonusCoins > 0) parts.push(`鼓励币 +${bonusCoins}`);
  if (perfectCoins > 0) parts.push(`零失误 +${perfectCoins}`);
  if (starChestCoins > 0) parts.push(`首通星级宝箱 +${starChestCoins}`);
  if (questCoins > 0) parts.push(`每日任务 +${questCoins}`);
  let rewardMsg = parts.length
    ? `本局共收获 +${game.roundCoins} 金币（${parts.join(" · ")}）`
    : `本局共收获 +${game.roundCoins} 金币`;
  if (newBadges.length) rewardMsg += ` · 新勋章【${newBadges.join("、")}】`;

  ui.result = {
      playerWon,
      stampText,
      title: playerWon
        ? (game.role === "police" ? "太神速了，小警官！" : "漂亮！成功大逃脱！")
        : (game.role === "police" ? "差一点点就抓到了！" : "被警察叔叔追上了！"),
      reasonText,
      stars,
      rewardMsg,
      cpm,
      acc,
      combo: game.maxCombo,
      sec,
      hasNext: !battle.active && game.course.id < COURSES.length && isCourseUnlocked(save, game.course.id + 1)
    };
    emit();
    if (resultTimer) clearTimeout(resultTimer);
    resultTimer = setTimeout(() => {
      resultTimer = null;
      if (game.phase === "caught" || game.phase === "escaped") {
        ui.showResult = true;
        emit();
      }
    }, 900);
}

function update(dt) {
  const worldW = getWorldW(game.activeMap, game.viewW);

  for (const c of game.clouds) {
    c.x -= 14 * dt;
    if (c.x < -140) c.x = worldW + 120;
  }
  if (game.activeMap === "snow") {
    for (const s of game.snowflakes) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y > game.viewH) { s.y = -10; s.x = Math.random() * (game.viewW + 200); }
      if (s.x < -20) s.x = game.viewW + 20;
    }
  }
  if (game.activeMap === "future") {
    game.monorailX -= 150 * dt;
    if (game.monorailX < -320) game.monorailX = worldW + 240;
  }

  if (game.shake > 0) game.shake = Math.max(0, game.shake - 22 * dt);
  if (game.turboTimer > 0) game.turboTimer = Math.max(0, game.turboTimer - dt);
  if (game.magnetTimer > 0) game.magnetTimer = Math.max(0, game.magnetTimer - dt);

  if (game.phase === "menu") {
    game.demoT = (game.demoT + dt * 0.032) % 0.85;
    game.police.pos = game.demoT * TRACK_UNITS;
    game.thief.pos = (game.demoT + 0.10) * TRACK_UNITS;
    game.police.anim += dt * 11;
    game.thief.anim += dt * 12;
    if (worldW > game.viewW) {
      const pt = sampleTrack(game.activeMap, game.police.pos / TRACK_UNITS, game.viewW, game.viewH);
      const targetCam = Math.max(0, Math.min(worldW - game.viewW, pt.x - game.viewW * 0.36));
      game.camX += (targetCam - game.camX) * Math.min(1, dt * 5);
    } else {
      game.camX = 0;
    }
    return;
  }

  if (game.phase === "playing") {
    const p = getPlayerActor();
    const r = getRivalActor();

    if (p.stumble > 0) {
      p.stumble = Math.max(0, p.stumble - dt);
      p.v *= Math.pow(0.08, dt);
    } else {
      p.v *= Math.pow(0.28, dt);
    }
    p.pos += p.v * dt;
    p.anim += dt * (4 + p.v * 0.14);

    if (battle.active) {
      const startX = 70;
      const span = TRACK_UNITS - 130;
      const policeIdx = game.role === "police" ? game.tapeIdx : battle.foeTapeIdx;
      const thiefIdx = game.role === "thief" ? game.tapeIdx : battle.foeTapeIdx;
      const targetPolicePos = startX + Math.min(1, policeIdx / battle.battleLen) * span;
      const targetThiefPos = startX + Math.min(1, (battle.chaseLead + thiefIdx) / battle.battleLen) * span;
      if (game.role === "police") {
        game.police.pos += (Math.min(targetPolicePos, game.thief.pos - 26) - game.police.pos) * Math.min(1, dt * 16);
        game.thief.pos += (targetThiefPos - game.thief.pos) * Math.min(1, dt * 7);
        game.thief.anim += dt * 8;
      } else {
        game.thief.pos += (targetThiefPos - game.thief.pos) * Math.min(1, dt * 16);
        game.police.pos += (Math.min(targetPolicePos, game.thief.pos - 26) - game.police.pos) * Math.min(1, dt * 7);
        game.police.anim += dt * 8;
      }
    } else {
    // 对手冰冻/减速逻辑
    let rivalV = RIVAL_SPEEDS[game.speedKey] || RIVAL_SPEEDS.easy;
    if (r.frozen > 0) {
      r.frozen = Math.max(0, r.frozen - dt);
      rivalV = 0;
    } else if (r.slowed > 0) {
      r.slowed = Math.max(0, r.slowed - dt);
      rivalV *= 0.42;
    }
    // 温柔橡皮筋：非变态快模式下，如果小偷领先太远会悄悄放慢等小朋友追上来
    if (game.speedKey !== "insane" && game.role === "police" && game.thief.pos - game.police.pos > 520) rivalV *= 0.60;
    r.v = rivalV;
    r.pos += r.v * dt;
    r.anim += dt * (r.frozen > 0 ? 0 : 6 + r.v * 0.16);
    }

    // 相机平滑跟随玩家
    const pPt = sampleTrack(game.activeMap, Math.min(1, p.pos / TRACK_UNITS), game.viewW, game.viewH);
    const rPt = sampleTrack(game.activeMap, Math.min(1, r.pos / TRACK_UNITS), game.viewW, game.viewH);
    if (game.speedKey === "insane" && r.frozen <= 0 && Math.random() < dt * 16) {
      spawnDustAt(rPt.x, rPt.y, rPt.facing, 1, "rgba(239,68,68,0.85)");
    }

    if (worldW > game.viewW) {
      const targetCam = Math.max(0, Math.min(worldW - game.viewW, pPt.x - game.viewW * 0.34));
      game.camX += (targetCam - game.camX) * Math.min(1, dt * 6);
    } else {
      game.camX = 0;
    }

    // 检测赛道上的金币 / 加速带 / 神秘礼盒
    const coinReach = game.magnetTimer > 0 ? 150 : 34;
    for (const item of game.pickups) {
      if (item.taken) continue;
      item.bob += dt * 4;
      const dist = Math.abs(p.pos - item.pos);
      if (item.type === "coin" && dist < coinReach) {
        item.taken = true;
        sfx.coin();
        if (game.trackCoins < 6) {
          game.trackCoins++;
          earnCoins(1);
          addPopup(pPt.x, pPt.y - 46, "+1 金币", "#d97706");
        } else {
          addPopup(pPt.x, pPt.y - 46, "本局赛道金币已满", "#64748b");
        }
        updateHud();
      } else if (item.type === "turbo" && dist < 34) {
        item.taken = true;
        game.turboTimer = 1.6;
        p.v = Math.max(p.v + 115, 195);
        game.shake = 6;
        sfx.turbo();
        spawnDustAt(pPt.x, pPt.y, pPt.facing, 12, "rgba(56,189,248,0.9)");
        addPopup(pPt.x, pPt.y - 62, "氮气加速!! 冲啊!", "#0284c7");
      } else if (item.type === "box" && dist < 36) {
        item.taken = true;
        triggerMysteryBox(p, r, pPt, rPt);
      }
    }

    if ((p.v > 30 || game.turboTimer > 0) && Math.random() < dt * 12) {
      const dustCol = game.turboTimer > 0 ? "rgba(56,189,248,0.85)"
        : p.vehicle === 3 ? "rgba(250,204,21,0.85)"
        : p.vehicle === 2 ? "rgba(148,163,184,0.75)"
        : "rgba(255,255,255,0.75)";
      spawnDustAt(pPt.x, pPt.y, pPt.facing, 1, dustCol);
    }

    if (!battle.active && game.police.pos >= game.thief.pos - 32) {
      game.police.pos = game.thief.pos - 26;
      game.shake = 10;
      const tPt = sampleTrack(game.activeMap, game.thief.pos / TRACK_UNITS, game.viewW, game.viewH);
      spawnDustAt(tPt.x, tPt.y, 1, 20, "rgba(255,255,255,0.95)");
      addPopup(tPt.x, tPt.y - 68, "抓住了!!", "#ef4444");
      finishRound(
        game.role === "police",
        game.role === "police" ? "你在超长赛道上神勇追击，成功抓获怪盗黑猫！" : "跑慢了一步，被警察叔叔追上了！",
        game.role === "police" ? "抓获归案！" : "落网啦！"
      );
    } else if (!battle.active && game.thief.pos >= TRACK_UNITS) {
      game.thief.pos = TRACK_UNITS;
      finishRound(
        game.role === "thief",
        game.role === "thief" ? "你一路狂飙，甩掉警察冲过了终点！" : "怪盗黑猫冲过终点溜走了，再来追他！",
        game.role === "thief" ? "成功逃脱！" : "让他跑了！"
      );
    }

    if (Math.random() < dt * 4) updateHud();
  }

  for (let i = game.dust.length - 1; i >= 0; i--) {
    const d = game.dust[i];
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.r += 8 * dt;
    d.life -= 1.8 * dt;
    if (d.life <= 0) game.dust.splice(i, 1);
  }
  for (let i = game.bananas.length - 1; i >= 0; i--) {
    game.bananas[i].life -= dt;
    if (game.bananas[i].life <= 0) game.bananas.splice(i, 1);
  }
  for (let i = game.popups.length - 1; i >= 0; i--) {
    const p = game.popups[i];
    p.y -= 28 * dt;
    p.life -= 0.85 * dt;
    if (p.life <= 0) game.popups.splice(i, 1);
  }
  for (let i = game.confetti.length - 1; i >= 0; i--) {
    const c = game.confetti[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 380 * dt;
    c.rot += c.vr * dt;
    if (c.y > game.viewH + 20) game.confetti.splice(i, 1);
  }
}

// ==================== 世界场景与赛道绘制 ====================
function strokeTrackCurve(mapId, W, H, steps, tMax = 1) {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const p = rawTrackPos(mapId, (i / steps) * tMax, W, H);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
}

function drawContactShadow(rx, ry) {
  ctx.fillStyle = "rgba(42, 33, 24, 0.22)";
  ctx.beginPath();
  ctx.ellipse(0, 3, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function fillShadedRound(x, y, w, h, r, top, bottom) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
}

function drawTree(x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = "rgba(42,33,24,0.16)";
  ctx.beginPath(); ctx.ellipse(0, 16, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#8b5a2b";
  ctx.fillRect(-3, 2, 6, 14);
  ctx.fillStyle = "#15803d";
  ctx.beginPath(); ctx.arc(0, -6, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#22c55e";
  ctx.beginPath(); ctx.arc(-6, -2, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(7, -1, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.beginPath(); ctx.arc(-4, -10, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawCurvedRoad(mapId, W, H, roadW, borderColor, roadColor, dashColor, tMax = 1) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const steps = MAPS[mapId].worldMul > 1 ? 260 : 160;

  ctx.save();
  ctx.translate(0, 5);
  strokeTrackCurve(mapId, W, H, steps, tMax);
  ctx.strokeStyle = "rgba(42, 33, 24, 0.18)";
  ctx.lineWidth = roadW + 16;
  ctx.stroke();
  ctx.restore();

  strokeTrackCurve(mapId, W, H, steps, tMax);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = roadW + 10;
  ctx.stroke();

  strokeTrackCurve(mapId, W, H, steps, tMax);
  ctx.strokeStyle = roadColor;
  ctx.lineWidth = roadW;
  ctx.stroke();

  strokeTrackCurve(mapId, W, H, steps, tMax);
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = Math.max(4, roadW * 0.18);
  ctx.stroke();

  strokeTrackCurve(mapId, W, H, steps, tMax);
  ctx.strokeStyle = dashColor;
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 14]);
  ctx.stroke();
  ctx.restore();
}

function drawScene() {
  syncCanvasSize();
  const W = game.viewW;
  const H = game.viewH;
  const worldW = getWorldW(game.activeMap, W);
  ctx.setTransform(game.dpr, 0, 0, game.dpr, 0, 0);

  ctx.save();
  if (game.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }

  // 世界空间（应用相机平移 camX）
  ctx.save();
  ctx.translate(-game.camX, 0);

  switch (game.activeMap) {
    case "playground": drawPlaygroundScene(W, H, worldW); break;
    case "beach":      drawBeachScene(W, H, worldW); break;
    case "night":      drawNightScene(W, H, worldW); break;
    case "desert":     drawDesertScene(W, H, worldW); break;
    case "snow":       drawSnowScene(W, H, worldW); break;
    case "future":     drawFutureScene(W, H, worldW); break;
    default:           drawPlaygroundScene(W, H, worldW); break;
  }

  // 终点旗帜
  const fin = sampleTrack(game.activeMap, 0.996, W, H);
  drawFinishFlag(fin.x, fin.y);

  // 赛道趣味道具（金币 / 氮气加速垫 / 神秘礼盒）
  for (const item of game.pickups) {
    if (item.taken) continue;
    const pt = sampleTrack(game.activeMap, item.pos / TRACK_UNITS, W, H);
    if (pt.x < game.camX - 50 || pt.x > game.camX + W + 50) continue;
    if (item.type === "coin") drawCoin(pt.x, pt.y - 16 + Math.sin(item.bob) * 4);
    else if (item.type === "turbo") drawTurboPad(pt.x, pt.y, pt.tilt);
    else if (item.type === "box") drawMysteryBox(pt.x, pt.y - 18 + Math.sin(item.bob) * 4);
  }

  // 香蕉皮
  for (const b of game.bananas) {
    const bp = sampleTrack(game.activeMap, Math.min(1, b.pos / TRACK_UNITS), W, H);
    drawBananaPeel(bp.x, bp.y + 4);
  }

  // 灰尘粒子
  for (const d of game.dust) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, d.life);
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 跟随宠物 + 警察 + 小偷 按 Y 坐标排序绘制
  const scale = MAPS[game.activeMap].charScale || 0.8;
  const pPt = sampleTrack(game.activeMap, Math.min(1, game.police.pos / TRACK_UNITS), W, H);
  const tPt = sampleTrack(game.activeMap, Math.min(1, game.thief.pos / TRACK_UNITS), W, H);
  const playerActor = getPlayerActor();

  const drawList = [
    { y: tPt.y, fn: () => drawThief(tPt.x, tPt.y, game.thief, game.phase === "caught", tPt.facing, tPt.tilt, scale, game.role === "thief") },
    { y: pPt.y, fn: () => drawPolice(pPt.x, pPt.y, game.police, game.activeMap === "night", pPt.facing, pPt.tilt, scale, game.role === "police") }
  ];

  if (save.equipped.pet && save.equipped.pet !== "pet_none") {
    const petPos = Math.max(0, playerActor.pos - 58);
    const petPt = sampleTrack(game.activeMap, Math.min(1, petPos / TRACK_UNITS), W, H);
    drawList.push({
      y: petPt.y - 1,
      fn: () => drawPet(petPt.x, petPt.y, save.equipped.pet, petPt.facing, playerActor.anim, scale)
    });
  }

  drawList.sort((a, b) => a.y - b.y);
  drawList.forEach((item) => item.fn());

  // 浮动漫画气泡（世界坐标）
  for (const p of game.popups) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.life * 1.4);
    ctx.font = "900 15px sans-serif";
    const tw = ctx.measureText(p.text).width + 18;
    const bx = Math.max(game.camX + tw / 2 + 8, Math.min(game.camX + W - tw / 2 - 8, p.x));
    const by = Math.max(58, p.y);
    ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
    roundRect(ctx, bx - tw / 2, by - 22, tw, 28, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = p.color; ctx.textAlign = "center";
    ctx.fillText(p.text, bx, by - 3);
    ctx.restore();
  }

  ctx.restore(); // 退出世界相机平移

  // 屏幕空间特效：雪花 / 边缘对手追踪提示 / 顶部雷达条 / 彩带
  if (game.activeMap === "snow") {
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (const s of game.snowflakes) {
      ctx.beginPath(); ctx.arc(s.x % W, s.y % H, s.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  if (game.phase === "playing") {
    drawEdgeRivalIndicator(W, H);
    drawRadarBar(W);
  }

  for (const c of game.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.c;
    ctx.fillRect(-c.w / 2, -3.5, c.w, 7);
    ctx.restore();
  }

  const vg = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.28, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
  vg.addColorStop(0, "rgba(255,255,255,0)");
  vg.addColorStop(1, "rgba(42, 33, 24, 0.2)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  ctx.restore();
}

// ---------- 6 大主题背景 ----------
function drawPlaygroundScene(W, H) {
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.34);
  sky.addColorStop(0, "#7dd3fc");
  sky.addColorStop(1, "#bbf7d0");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const grass = ctx.createLinearGradient(0, H * 0.18, 0, H);
  grass.addColorStop(0, "#86efac");
  grass.addColorStop(1, "#4ade80");
  ctx.fillStyle = grass;
  ctx.fillRect(0, H * 0.16, W, H);

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath(); ctx.arc(W * 0.16, 36, 16, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(W * 0.16 + 18, 32, 20, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(W * 0.16 + 38, 36, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fde68a";
  ctx.beginPath(); ctx.arc(W - 54, 34, 18, 0, Math.PI * 2); ctx.fill();

  for (let x = 36; x < W; x += 118) drawTree(x, 52, 0.92 + ((x / 118) % 3) * 0.08);

  ctx.fillStyle = "#fef08a"; ctx.strokeStyle = "#2a2118"; ctx.lineWidth = 2;
  for (let x = 90; x < W - 60; x += 150) {
    ctx.beginPath(); ctx.moveTo(x, 14); ctx.lineTo(x + 18, 24); ctx.lineTo(x, 34); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  const cx = W * 0.5;
  const cy = 58 + (H - 82) * 0.54;
  const rx = Math.min(W * 0.40, W / 2 - Math.max(68, W * 0.075));
  const ry = (H - 82) * 0.37;

  drawCurvedRoad("playground", W, H, 46, "#7f1d1d", "#dc5648", "rgba(255,255,255,0.9)", 1 / 3);

  const infield = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(rx, ry));
  infield.addColorStop(0, "#4ade80");
  infield.addColorStop(1, "#16a34a");
  ctx.fillStyle = infield;
  ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(20, rx - 30), Math.max(15, ry - 30), 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.82)"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(cx, cy - Math.max(10, ry - 34)); ctx.lineTo(cx, cy + Math.max(10, ry - 34)); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, Math.min(28, ry * 0.28), 0, Math.PI * 2); ctx.stroke();

  const p = getPlayerActor();
  const lap = Math.min(3, Math.floor((p.pos / TRACK_UNITS) * 3) + 1);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.font = "900 17px sans-serif";
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(21, 128, 61, 0.45)";
  ctx.shadowBlur = 6;
  ctx.fillText(`阳光小学 400米 操场 · 第 ${lap} / 3 圈`, cx, cy + 6);
  ctx.shadowBlur = 0;
}

function drawBeachScene(W, H, worldW) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#38bdf8");
  sky.addColorStop(0.42, "#bae6fd");
  sky.addColorStop(0.56, "#0ea5e9");
  sky.addColorStop(1, "#075985");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, worldW, H);

  ctx.fillStyle = "#fde68a";
  ctx.beginPath(); ctx.arc(game.camX + W - 110, 62, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(253, 224, 71, 0.28)";
  ctx.beginPath(); ctx.arc(game.camX + W - 110, 62, 40, 0, Math.PI * 2); ctx.fill();
  drawClouds();

  const seaY = H * 0.56;
  ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 2;
  for (let x = 30; x < worldW; x += 120) {
    ctx.beginPath(); ctx.moveTo(x, seaY + 24); ctx.quadraticCurveTo(x + 25, seaY + 14, x + 50, seaY + 24); ctx.stroke();
  }

  // 沿途海景地标：灯塔、帆船、小鲸鱼
  for (let x = 280; x < worldW - 180; x += 560) {
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, seaY + 4); ctx.lineTo(x, seaY - 40); ctx.lineTo(x + 30, seaY + 4); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ef4444"; ctx.fillRect(x - 14, seaY + 4, 48, 10); ctx.strokeRect(x - 14, seaY + 4, 48, 10);
  }

  // 红色灯塔在中间岛屿
  const lhX = worldW * 0.52;
  ctx.fillStyle = "#ef4444"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
  ctx.fillRect(lhX - 14, seaY - 82, 28, 86); ctx.strokeRect(lhX - 14, seaY - 82, 28, 86);
  ctx.fillStyle = "#fff"; ctx.fillRect(lhX - 14, seaY - 56, 28, 18); ctx.fillRect(lhX - 14, seaY - 22, 28, 16);
  ctx.fillStyle = "#facc15"; ctx.beginPath(); ctx.arc(lhX, seaY - 88, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // 跨海桥墩
  for (let k = 0.08; k <= 0.94; k += 0.11) {
    const p = rawTrackPos("beach", k, W, H);
    ctx.fillStyle = "#dc2626"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
    ctx.fillRect(p.x - 8, p.y, 16, H - p.y); ctx.strokeRect(p.x - 8, p.y, 16, H - p.y);
  }
  drawCurvedRoad("beach", W, H, 38, "#1e293b", "#475569", "#fef08a");
}

function drawNightScene(W, H, worldW) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#0f172a");
  sky.addColorStop(1, "#312e81");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, worldW, H);

  for (const s of game.nightStars) {
    if (s.x > worldW) continue;
    const a = 0.4 + 0.6 * Math.abs(Math.sin(Date.now() * 0.002 + s.p));
    ctx.fillStyle = `rgba(254,249,195,${a.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(s.x, s.y % (H * 0.6), s.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#fef08a"; ctx.beginPath(); ctx.arc(game.camX + W - 95, 58, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#1e1b4b"; ctx.beginPath(); ctx.arc(game.camX + W - 85, 52, 18, 0, Math.PI * 2); ctx.fill();

  // 沿途亮灯城市高楼
  for (let x = 20; x < worldW; x += 115) {
    const bh = 85 + ((x * 7) % 85);
    ctx.fillStyle = "rgba(15,23,42,0.75)";
    ctx.fillRect(x, H - bh, 86, bh);
    ctx.fillStyle = "rgba(253,224,71,0.42)";
    ctx.fillRect(x + 12, H - bh + 14, 14, 14);
    ctx.fillRect(x + 44, H - bh + 28, 14, 14);
    ctx.fillRect(x + 22, H - bh + 52, 14, 14);
  }

  for (let x = 70; x < worldW; x += 210) {
    ctx.fillStyle = "#facc15";
    ctx.fillRect(x, H * 0.42, 4, 46);
    ctx.beginPath(); ctx.arc(x + 2, H * 0.42, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(250, 204, 21, 0.16)";
    ctx.beginPath(); ctx.arc(x + 2, H * 0.42, 22, 0, Math.PI * 2); ctx.fill();
  }

  drawCurvedRoad("night", W, H, 36, "#0ea5e9", "#1e293b", "#facc15");
}

function drawDesertScene(W, H, worldW) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#fb923c");
  bg.addColorStop(0.35, "#fde68a");
  bg.addColorStop(1, "#f59e0b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, worldW, H);

  // 红岩平顶山
  ctx.fillStyle = "#c2410c";
  for (let mx = 180; mx < worldW; mx += 440) {
    ctx.beginPath();
    ctx.moveTo(mx - 76, H * 0.36); ctx.lineTo(mx - 42, H * 0.14); ctx.lineTo(mx + 42, H * 0.14); ctx.lineTo(mx + 76, H * 0.36);
    ctx.fill();
  }
  // 仙人掌
  for (let cx = 120; cx < worldW; cx += 280) {
    const cy = (Math.floor(cx / 280) % 2 === 0) ? H * 0.89 : H * 0.33;
    ctx.fillStyle = "#15803d"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
    roundRect(ctx, cx, cy - 36, 10, 36, 5); ctx.fill(); ctx.stroke();
    roundRect(ctx, cx - 10, cy - 26, 10, 7, 3); ctx.fill(); ctx.stroke();
    roundRect(ctx, cx + 10, cy - 20, 10, 7, 3); ctx.fill(); ctx.stroke();
  }

  ctx.fillStyle = "rgba(180, 83, 9, 0.18)";
  for (let x = 40; x < worldW; x += 160) {
    ctx.beginPath(); ctx.ellipse(x, H * 0.78, 70, 16, 0, 0, Math.PI * 2); ctx.fill();
  }

  drawCurvedRoad("desert", W, H, 38, "#7c2d12", "#92400e", "#fef08a");
}

function drawSnowScene(W, H) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#bae6fd");
  bg.addColorStop(1, "#f8fafc");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const spots = [
    { x: W * 0.09, y: H * 0.25 }, { x: W * 0.91, y: H * 0.25 },
    { x: W * 0.50, y: H * 0.20 }, { x: W * 0.50, y: H * 0.92 }
  ];
  spots.forEach((s) => {
    ctx.fillStyle = "#15803d"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(s.x, s.y - 32); ctx.lineTo(s.x - 18, s.y); ctx.lineTo(s.x + 18, s.y); ctx.closePath();
    ctx.fill(); ctx.stroke();
  });

  drawCurvedRoad("snow", W, H, 36, "#334155", "#64748b", "#e0f2fe", 1 / 3);

  const cx = W * 0.5;
  const cy = 58 + (H - 82) * 0.56;
  ctx.fillStyle = "#b45309"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
  roundRect(ctx, cx - 28, cy - 18, 56, 36, 8); ctx.fill(); ctx.stroke();

  const p = getPlayerActor();
  const lap = Math.min(3, Math.floor((p.pos / TRACK_UNITS) * 3) + 1);
  ctx.fillStyle = "#1e293b";
  ctx.font = "900 14px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`冰雪 8 字环 · 第 ${lap} / 3 圈`, cx, H - 10);
}

const FUTURE_CODES = [
  "if (fast) catch();", "for (i=0; i<9;)", "bot.run();", "print('WIN!')",
  "speed += 99;", "while (chase)", "hero.fly();", "score = 100;"
];

function drawFutureScene(W, H, worldW) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#0284c7");
  sky.addColorStop(1, "#e0f2fe");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, worldW, H);

  // 悬浮单轨
  const railY = 82;
  ctx.fillStyle = "#94a3b8"; ctx.fillRect(0, railY + 14, worldW, 6);
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
  roundRect(ctx, game.monorailX, railY - 6, 160, 22, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#38bdf8"; ctx.fillRect(game.monorailX + 14, railY, 132, 8);

  // 沿途代码大屏幕
  for (let i = 0; i < FUTURE_CODES.length; i++) {
    const bx = 180 + i * ((worldW - 360) / (FUTURE_CODES.length - 1));
    ctx.fillStyle = "#0f172a"; ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2.5;
    roundRect(ctx, bx - 64, 118, 128, 40, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#4ade80"; ctx.font = "900 12px ui-monospace, monospace"; ctx.textAlign = "center";
    ctx.fillText(FUTURE_CODES[i], bx, 143);
  }

  drawCurvedRoad("future", W, H, 36, "#22d3ee", "#0f172a", "#4ade80");
}

function drawClouds() {
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  for (const c of game.clouds) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, 16 * c.s, 0, Math.PI * 2);
    ctx.arc(c.x + 18 * c.s, c.y - 6 * c.s, 20 * c.s, 0, Math.PI * 2);
    ctx.arc(c.x + 38 * c.s, c.y, 14 * c.s, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------- 赛道趣味道具绘制 ----------
function drawCoin(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(42,33,24,0.18)";
  ctx.beginPath(); ctx.ellipse(0, 11, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(-3, -3, 2, 0, 0, 11);
  g.addColorStop(0, "#fef08a");
  g.addColorStop(1, "#f59e0b");
  ctx.fillStyle = g; ctx.strokeStyle = "#92400e"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#b45309"; ctx.font = "900 11px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("¥", 0, 4);
  ctx.restore();
}

function drawTurboPad(x, y, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.fillStyle = "#0ea5e9"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
  roundRect(ctx, -20, -10, 40, 20, 5); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "#fef08a"; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-10, -5); ctx.lineTo(-2, 0); ctx.lineTo(-10, 5);
  ctx.moveTo(2, -5); ctx.lineTo(10, 0); ctx.lineTo(2, 5);
  ctx.stroke();
  ctx.restore();
}

function drawMysteryBox(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(42,33,24,0.18)";
  ctx.beginPath(); ctx.ellipse(0, 14, 12, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#7c2d12"; ctx.lineWidth = 2.5;
  fillShadedRound(-13, -13, 26, 26, 6, "#fb923c", "#ea580c");
  ctx.fillStyle = "#fef08a";
  ctx.fillRect(-3, -13, 6, 26);
  ctx.fillRect(-13, -3, 26, 6);
  ctx.fillStyle = "#7c2d12"; ctx.font = "900 15px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("?", 0, 5);
  ctx.restore();
}

function drawFinishFlag(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#facc15"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
  ctx.fillRect(-3, -54, 6, 56); ctx.strokeRect(-3, -54, 6, 56);
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(3, -54, 44, 22); ctx.strokeRect(3, -54, 44, 22);
  ctx.fillStyle = "#fff"; ctx.font = "900 11px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("终点", 25, -39);
  ctx.restore();
}

function drawBananaPeel(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#facc15"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-11, 4); ctx.quadraticCurveTo(0, -9, 11, 4); ctx.quadraticCurveTo(0, 0, -11, 4);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ==================== 角色、装扮、4 档载具与宠物绘制 ====================
function drawEquippedHat(hatId) {
  ctx.strokeStyle = "#1f2430";
  ctx.lineWidth = 2.5;
  if (hatId === "hat_cowboy") {
    ctx.fillStyle = "#92400e";
    ctx.beginPath(); ctx.ellipse(0, -68, 22, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    roundRect(ctx, -12, -82, 24, 14, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#facc15"; ctx.fillRect(-12, -72, 24, 4);
    return;
  }
  if (hatId === "hat_astro") {
    ctx.fillStyle = "rgba(186,230,253,0.55)";
    ctx.beginPath(); ctx.arc(0, -59, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-6, -65, 4, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (hatId === "hat_crown") {
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(-13, -68); ctx.lineTo(-14, -84); ctx.lineTo(-5, -75);
    ctx.lineTo(0, -87); ctx.lineTo(5, -75); ctx.lineTo(14, -84); ctx.lineTo(13, -68);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ef4444"; ctx.beginPath(); ctx.arc(0, -73, 3, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (hatId === "hat_dino") {
    ctx.fillStyle = "#16a34a";
    roundRect(ctx, -16, -77, 32, 14, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#facc15";
    ctx.beginPath(); ctx.moveTo(-10, -77); ctx.lineTo(-6, -85); ctx.lineTo(-2, -77); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -77); ctx.lineTo(4, -85); ctx.lineTo(8, -77); ctx.fill(); ctx.stroke();
    return;
  }
  // 默认经典警帽
  ctx.fillStyle = "#1e3a8a";
  roundRect(ctx, -15, -75, 30, 11, 4); ctx.fill(); ctx.stroke();
  ctx.fillRect(-4, -67, 22, 4);
  ctx.fillStyle = "#facc15"; ctx.fillRect(-3, -73, 6, 5);
}

function getCarColors(carId) {
  if (carId === "car_flame") return { body: "#dc2626", roof: "#fef08a", stripe: "#f97316" };
  if (carId === "car_dino")  return { body: "#15803d", roof: "#bbf7d0", stripe: "#facc15" };
  if (carId === "car_gold")  return { body: "#eab308", roof: "#fef9c3", stripe: "#ef4444" };
  return { body: "#1d4ed8", roof: "#ffffff", stripe: "#38bdf8" };
}

function drawIceOverlay() {
  ctx.fillStyle = "rgba(125,211,252,0.52)";
  ctx.strokeStyle = "#0284c7";
  ctx.lineWidth = 3;
  roundRect(ctx, -28, -82, 56, 86, 10);
  ctx.fill(); ctx.stroke();
}

function drawPolice(x, y, actor, isNight, facing, tilt, scale, isPlayer) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);
  ctx.rotate(tilt);
  if (actor.stumble > 0) ctx.rotate(-0.28);
  drawContactShadow(actor.vehicle >= 2 ? 34 : 16, actor.vehicle >= 2 ? 7 : 5);

  const carCol = getCarColors(isPlayer ? save.equipped.car : "car_classic");

  // 第 4 档：20连击超级直升机（悬空飞行！）
  if (actor.vehicle === 3) {
    const hover = -26 + Math.sin(Date.now() * 0.01) * 5;
    ctx.translate(0, hover);
    // 尾翼
    ctx.fillStyle = carCol.body; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
    ctx.fillRect(-62, -32, 34, 9); ctx.strokeRect(-62, -32, 34, 9);
    ctx.beginPath(); ctx.arc(-62, -28, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 机身
    roundRect(ctx, -34, -46, 72, 34, 16); ctx.fill(); ctx.stroke();
    // 驾驶舱玻璃
    ctx.fillStyle = "#bae6fd";
    ctx.beginPath(); ctx.arc(16, -30, 15, -Math.PI * 0.5, Math.PI * 0.5); ctx.fill(); ctx.stroke();
    // 起落架
    ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-24, -4); ctx.lineTo(26, -4); ctx.moveTo(-12, -12); ctx.lineTo(-12, -4); ctx.moveTo(14, -12); ctx.lineTo(14, -4); ctx.stroke();
    // 旋转主螺旋桨
    const bladeW = 24 + Math.abs(Math.sin(Date.now() * 0.04)) * 42;
    ctx.fillStyle = "#1f2430";
    ctx.fillRect(-3, -58, 6, 12);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-bladeW, -60, bladeW * 2, 5); ctx.strokeRect(-bladeW, -60, bladeW * 2, 5);
    if (actor.frozen > 0) drawIceOverlay();
    ctx.restore();
    return;
  }

  // 第 3 档：拉风警车（带涂装皮肤！）
  if (actor.vehicle === 2) {
    const bob = Math.sin(actor.anim * 2) * 1.8;
    ctx.translate(0, bob);
    if (isNight) {
      ctx.fillStyle = "rgba(254,249,195,0.28)";
      ctx.beginPath(); ctx.moveTo(54, -24); ctx.lineTo(190, -44); ctx.lineTo(190, 8); ctx.lineTo(54, -12); ctx.fill();
    }
    ctx.fillStyle = carCol.stripe;
    ctx.beginPath(); ctx.moveTo(-56, -14); ctx.lineTo(-78 - Math.random() * 12, -18); ctx.lineTo(-56, -24); ctx.fill();
    ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 3;
    fillShadedRound(-54, -34, 108, 26, 8, carCol.roof, carCol.body);
    fillShadedRound(-30, -56, 60, 24, 9, "#ffffff", carCol.roof);
    ctx.fillStyle = "#7dd3fc"; ctx.fillRect(-22, -52, 44, 17);
    ctx.fillStyle = "rgba(255,255,255,0.45)"; ctx.fillRect(-20, -51, 16, 6);
    ctx.fillStyle = "#fed7aa"; ctx.beginPath(); ctx.arc(4, -42, 8, 0, Math.PI * 2); ctx.fill();
    const flash = Math.floor(Date.now() / 140) % 2 === 0;
    ctx.fillStyle = flash ? "#ef4444" : "#3b82f6";
    ctx.fillRect(-8, -64, 16, 8); ctx.strokeRect(-8, -64, 16, 8);
    ctx.fillStyle = flash ? "rgba(239,68,68,0.32)" : "rgba(59,130,246,0.32)";
    ctx.beginPath(); ctx.arc(0, -60, 24, 0, Math.PI * 2); ctx.fill();
    drawWheel(-30, -6, 12, actor.anim);
    drawWheel(30, -6, 12, actor.anim);
    if (actor.frozen > 0) drawIceOverlay();
    ctx.restore();
    return;
  }

  if (actor.vehicle === 1) {
    drawWheel(-22, -6, 13, actor.anim);
    drawWheel(22, -6, 13, actor.anim);
    ctx.strokeStyle = carCol.body; ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-22, -6); ctx.lineTo(0, -24); ctx.lineTo(22, -6);
    ctx.moveTo(0, -24); ctx.lineTo(-10, -34);
    ctx.moveTo(14, -36); ctx.lineTo(22, -6);
    ctx.stroke();
    ctx.translate(0, -26);
  }

  const legSwing = Math.sin(actor.anim) * 14;
  const bounce = Math.abs(Math.sin(actor.anim)) * 4;
  ctx.translate(0, -bounce);

  ctx.strokeStyle = "#1e3a8a"; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, -18); ctx.lineTo(-4 + legSwing, 0);
  ctx.moveTo(4, -18); ctx.lineTo(4 - legSwing, 0);
  ctx.stroke();

  ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
  fillShadedRound(-13, -46, 26, 30, 8, "#60a5fa", "#1d4ed8");
  ctx.fillStyle = "#facc15"; ctx.beginPath(); ctx.arc(5, -36, 3.5, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(14 - legSwing * 0.6, -28); ctx.stroke();

  ctx.fillStyle = "#fed7aa"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, -58, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#1f2430"; ctx.beginPath(); ctx.arc(6, -60, 2.3, 0, Math.PI * 2); ctx.fill();

  drawEquippedHat(isPlayer ? save.equipped.hat : "hat_cap");

  if (actor.stumble > 0) drawDizzyStars(0, -88);
  if (actor.frozen > 0) drawIceOverlay();
  ctx.restore();
}

function drawThief(x, y, actor, isCaught, facing, tilt, scale, isPlayer) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);
  ctx.rotate(tilt);
  if (actor.stumble > 0) ctx.rotate(-0.26);
  drawContactShadow(actor.vehicle >= 2 && !isCaught ? 28 : 16, actor.vehicle >= 2 && !isCaught ? 7 : 5);

  if (actor.vehicle === 3 && !isCaught) {
    // 喷气飞行器形态
    ctx.translate(0, -24 + Math.sin(Date.now() * 0.012) * 5);
    ctx.fillStyle = "#f97316";
    ctx.beginPath(); ctx.moveTo(-18, -14); ctx.lineTo(-34 - Math.random() * 14, -4); ctx.lineTo(-10, -4); ctx.fill();
  } else if (actor.vehicle === 2 && !isCaught) {
    drawWheel(-24, -6, 12, actor.anim);
    drawWheel(24, -6, 12, actor.anim);
    ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
    fillShadedRound(-28, -28, 54, 18, 7, "#f87171", "#b91c1c");
    ctx.translate(0, -24);
  } else if (actor.vehicle === 1 && !isCaught) {
    ctx.fillStyle = "#f97316"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
    roundRect(ctx, -24, -10, 48, 7, 4); ctx.fill(); ctx.stroke();
    drawWheel(-15, -2, 5, actor.anim);
    drawWheel(15, -2, 5, actor.anim);
    ctx.translate(0, -10);
  }

  const legSwing = isCaught || actor.frozen > 0 ? 0 : Math.sin(actor.anim) * 15;
  const bounce = isCaught || actor.frozen > 0 ? 0 : Math.abs(Math.sin(actor.anim)) * 4;
  ctx.translate(0, -bounce);

  if (!isCaught) {
    ctx.fillStyle = "#d6b37c"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(-18, -36, 14, 17, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#166534"; ctx.font = "900 13px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("$", -18, -31);
  } else {
    ctx.fillStyle = "#d6b37c"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(26, -8, 13, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, -18); ctx.lineTo(-4 + legSwing, 0);
  ctx.moveTo(4, -18); ctx.lineTo(4 - legSwing, 0);
  ctx.stroke();

  ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
  fillShadedRound(-13, -46, 26, 30, 8, "#ffffff", "#e2e8f0");
  ctx.fillStyle = "#1f2430";
  ctx.fillRect(-12, -40, 24, 5);
  ctx.fillRect(-12, -30, 24, 5);

  ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 5.5;
  ctx.beginPath();
  if (isCaught) {
    ctx.moveTo(-10, -40); ctx.lineTo(-18, -68);
    ctx.moveTo(10, -40); ctx.lineTo(18, -68);
  } else {
    ctx.moveTo(0, -40); ctx.lineTo(14 - legSwing * 0.6, -28);
  }
  ctx.stroke();

  ctx.fillStyle = "#fed7aa"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, -58, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#1f2430"; ctx.fillRect(-11, -63, 24, 8);
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(5, -59, 2.6, 0, Math.PI * 2); ctx.fill();

  if (isPlayer && save.equipped.hat !== "hat_cap") {
    drawEquippedHat(save.equipped.hat);
  } else {
    ctx.fillStyle = "#1f2430"; ctx.beginPath(); ctx.arc(0, -64, 14, Math.PI, 0); ctx.fill();
  }

  if (isCaught || actor.stumble > 0) drawDizzyStars(0, -88);
  if (actor.frozen > 0) drawIceOverlay();
  ctx.restore();
}

function drawPet(x, y, petId, facing, anim, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);
  drawContactShadow(16, 4);
  const hop = Math.abs(Math.sin(anim * 1.4)) * 7;
  ctx.translate(0, -hop);

  if (petId === "pet_shiba") {
    // 可爱柴犬小警犬
    ctx.fillStyle = "#f59e0b"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
    roundRect(ctx, -14, -20, 26, 14, 6); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(12, -24, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ef4444"; ctx.fillRect(4, -17, 12, 4); // 红领巾
    ctx.fillStyle = "#1f2430"; ctx.beginPath(); ctx.arc(16, -26, 2, 0, Math.PI * 2); ctx.fill();
  } else if (petId === "pet_dino") {
    // 迷你小恐龙
    ctx.fillStyle = "#22c55e"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
    roundRect(ctx, -12, -26, 22, 20, 8); ctx.fill(); ctx.stroke();
    roundRect(ctx, 2, -38, 18, 14, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#1f2430"; ctx.beginPath(); ctx.arc(14, -33, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (petId === "pet_robot") {
    // 悬浮小机器人
    ctx.translate(0, -18 + Math.sin(Date.now() * 0.008) * 5);
    ctx.fillStyle = "#38bdf8"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
    roundRect(ctx, -12, -24, 24, 22, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#0f172a"; ctx.fillRect(-8, -19, 16, 9);
    ctx.fillStyle = "#4ade80"; ctx.fillRect(-5, -16, 4, 4); ctx.fillRect(2, -16, 4, 4);
    ctx.fillStyle = "#facc15"; ctx.beginPath(); ctx.arc(0, -29, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawWheel(x, y, r, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle * 2);
  ctx.fillStyle = "#111827"; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#94a3b8"; ctx.beginPath(); ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e2e8f0"; ctx.beginPath(); ctx.arc(-r * 0.12, -r * 0.12, r * 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.55, 0); ctx.lineTo(r * 0.55, 0);
  ctx.moveTo(0, -r * 0.55); ctx.lineTo(0, r * 0.55);
  ctx.stroke();
  ctx.restore();
}

function drawDizzyStars(x, y) {
  const t = Date.now() / 180;
  ctx.fillStyle = "#facc15"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    const a = t + (i * Math.PI * 2) / 3;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * 16, y + Math.sin(a) * 5, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

function drawEdgeRivalIndicator(W, H) {
  const r = getRivalActor();
  const rPt = sampleTrack(game.activeMap, Math.min(1, r.pos / TRACK_UNITS), W, H);
  const sx = rPt.x - game.camX;
  if (sx >= 24 && sx <= W - 24) return;
  const gap = Math.max(1, Math.round(Math.abs(game.thief.pos - game.police.pos) / 4));
  const onRight = sx > W - 24;
  const label = onRight ? `对手在前方 ${gap}米 →` : `← 对手在后方 ${gap}米`;
  const bx = onRight ? W - 148 : 14;
  const by = Math.max(66, Math.min(H - 42, rPt.y - 16));
  ctx.save();
  ctx.fillStyle = "#fef08a"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
  roundRect(ctx, bx, by, 134, 28, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#dc2626"; ctx.font = "900 12px sans-serif"; ctx.textAlign = "center";
  ctx.fillText(label, bx + 67, by + 18);
  ctx.restore();
}

function drawRadarBar(W) {
  if (battle.active) return;
  const bx = 24, by = 12, bw = W - 48, bh = 24;
  ctx.fillStyle = "rgba(255,253,246,0.94)";
  ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
  roundRect(ctx, bx, by, bw, bh, 12); ctx.fill(); ctx.stroke();

  const pPct = Math.max(0, Math.min(1, game.police.pos / TRACK_UNITS));
  const tPct = Math.max(0, Math.min(1, game.thief.pos / TRACK_UNITS));

  ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(bx + 18, by + bh / 2); ctx.lineTo(bx + bw - 120, by + bh / 2); ctx.stroke();

  const trackW = bw - 138;
  const px = bx + 18 + pPct * trackW;
  const tx = bx + 18 + tPct * trackW;

  ctx.fillStyle = "#2563eb";
  ctx.beginPath(); ctx.arc(px, by + bh / 2, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2; ctx.stroke();

  ctx.fillStyle = "#1f2430";
  ctx.beginPath(); ctx.arc(tx, by + bh / 2, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#facc15"; ctx.fillRect(tx - 4, by + bh / 2 - 2, 8, 4);

  const gap = Math.max(0, Math.round((game.thief.pos - game.police.pos) / 4));
  ctx.fillStyle = "#1f2430"; ctx.font = "900 13px sans-serif"; ctx.textAlign = "right";
  ctx.fillText(`相距 ${gap} 米`, bx + bw - 14, by + 16);
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function stopBattleCountdown() {
  if (battle.countdownTimer) {
    clearInterval(battle.countdownTimer);
    battle.countdownTimer = null;
  }
  battle.countdown = 0;
}

function stopBattlePoll() {
  if (battle.pollTimer) {
    clearInterval(battle.pollTimer);
    battle.pollTimer = null;
  }
  stopBattleCountdown();
}

function setBattlePollInterval(ms) {
  if (battle.pollTimer && battle.pollMs === ms) return;
  if (battle.pollTimer) clearInterval(battle.pollTimer);
  battle.pollMs = ms;
  battle.pollTimer = setInterval(pollBattle, ms);
}

function ensureBattleCountdown() {
  if (battle.countdownTimer) return;
  battle.countdownTimer = setInterval(() => {
    const data = battle.room;
    if (!data || data.status !== "racing" || battle.startedRoundNo === battle.roundNo) {
      stopBattleCountdown();
      emit();
      return;
    }
    const remainMs = (data.startAt || 0) - (Date.now() + battle.clockOffset);
    if (remainMs <= 0) {
      stopBattleCountdown();
      startGame(data.courseId || 1);
      return;
    }
    const nextSec = Math.max(1, Math.ceil(remainMs / 1000));
    if (nextSec !== battle.countdown) {
      battle.countdown = nextSec;
      emit();
    }
  }, 100);
}

function renderBattleRoom(data) {
  if (data.serverNow) {
    battle.clockOffset = data.serverNow - Date.now();
  }
  battle.room = data;
  battle.seed = data.seed || 1;
  battle.roundNo = Number(data.roundNo) || 1;
  battle.battleLen = Number(data.battleLen) || BATTLE_LEN;
  battle.chaseLead = Number(data.chaseLead ?? DEFAULT_CHASE_LEAD);
  battle.thiefGoal = Number(data.thiefGoal) || (battle.battleLen - battle.chaseLead);
  battle.myRole = data.myRole === "thief" ? "thief" : "police";
  battle.foeRole = battle.myRole === "police" ? "thief" : "police";

  const foe = (data.racers || []).find((r) => r.id !== data.meId);
  if (foe) {
    battle.foeTapeIdx = Math.max(0, Number(foe.tapeIdx) || 0);
    battle.foeName = foe.nickname;
  }

  if (data.status === "waiting") {
    stopBattleCountdown();
    ui.showResult = false;
    ui.result = null;
    game.phase = "battle";
    game.role = battle.myRole;
    battle.statusText = data.guestId
      ? (data.hostId === data.meId ? "好友已就位，点下方按钮开追！" : "等房主点击开始追捕…")
      : "把邀请链接发给好友吧";
    setBattlePollInterval(500);
  } else if (data.status === "racing") {
    setBattlePollInterval(500);
    if (battle.startedRoundNo !== battle.roundNo) {
      ui.showResult = false;
      ui.result = null;
      game.phase = "battle";
      game.role = battle.myRole;
      const remainMs = (data.startAt || 0) - (Date.now() + battle.clockOffset);
      if (remainMs <= 0) {
        stopBattleCountdown();
        startGame(data.courseId || 1);
        return;
      }
      battle.countdown = Math.max(1, Math.ceil(remainMs / 1000));
      battle.statusText = "准备开追！";
      ensureBattleCountdown();
    }
  } else if (data.status === "finished") {
    stopBattleCountdown();
    // 留在结算页时保持低频轮询，房主点“攻守互换 · 再来一局”时好友可自动同步进入下一局
    setBattlePollInterval(1000);
    if (battle.finishedRoundNo !== battle.roundNo && data.winnerId) {
      battle.finishedRoundNo = battle.roundNo;
      const playerWon = data.winnerId === data.meId;
      const caught = data.winReason === "caught";
      if (caught) {
        game.police.pos = Math.max(70, game.thief.pos - 26);
        game.shake = 10;
        const tPt = sampleTrack(game.activeMap, Math.min(1, game.thief.pos / TRACK_UNITS), game.viewW, game.viewH);
        spawnDustAt(tPt.x, tPt.y, 1, 20, "rgba(255,255,255,0.95)");
        addPopup(tPt.x, tPt.y - 68, "抓住了!!", "#ef4444");
      } else {
        game.thief.pos = TRACK_UNITS - 50;
      }
      if (game.phase === "playing" || game.phase === "battle") {
        let reasonText = "";
        let stampText = "";
        if (battle.myRole === "police") {
          reasonText = playerWon
            ? `神速追击！成功抓获好友 ${battle.foeName}！`
            : `${battle.foeName} 抢先冲线溜走了，攻守互换再追！`;
          stampText = playerWon ? "抓获归案！" : "让他跑了！";
        } else {
          reasonText = playerWon
            ? `甩掉 ${battle.foeName} 冲过终点，成功大逃脱！`
            : `被 ${battle.foeName} 追上抓住了，换你来抓他吧！`;
          stampText = playerWon ? "成功逃脱！" : "落网啦！";
        }
        finishRound(playerWon, reasonText, stampText);
        return;
      }
    }
  }
  emit();
}

async function reportBattleProgress() {
  if (!battle.active || !cloudSession) return;
  if (battle.reportInflight) {
    battle.reportQueued = true;
    return;
  }
  battle.reportInflight = true;
  battle.reportQueued = false;
  try {
    const data = await battleRequest(cloudSession, {
      action: "progress",
      code: battle.code,
      roundNo: battle.roundNo,
      tapeIdx: game.tapeIdx,
      hits: game.hits,
      misses: game.misses
    });
    renderBattleRoom(data);
  } catch (_) {
  } finally {
    battle.reportInflight = false;
    if (battle.reportQueued && game.phase === "playing") {
      reportBattleProgress();
    }
  }
}

async function pollBattle() {
  if (document.hidden || !battle.active || !cloudSession) return;
  try {
    const data = await fetchBattle(cloudSession, battle.code);
    renderBattleRoom(data);
  } catch (err) {
    battle.statusText = err.message || "房间连接失败";
    emit();
  }
}

function onVisibilityChange() {
  if (!document.hidden && battle.active && cloudSession) {
    pollBattle();
  }
}

  function tapeView() {
    refillTape(24);
    const start = Math.max(0, game.tapeIdx - 2);
    const end = Math.min(game.tape.length, game.tapeIdx + 20);
    return game.tape.slice(start, end).map((item, idx) => {
      const i = start + idx;
      return {
        ch: item.ch === " " ? "␣" : item.ch,
        space: item.ch === " ",
        done: i < game.tapeIdx,
        current: i === game.tapeIdx
      };
    });
  }

  function getView() {
    const p = getPlayerActor();
    const total = game.hits + game.misses;
    const acc = total ? Math.round((game.hits / total) * 100) : 100;
    const mins = Math.max(0.05, (Date.now() - (game.startTime || Date.now())) / 60000);
    const cpm = game.phase === "playing" ? Math.round(game.hits / mins) : 0;
    const cur = game.tape[game.tapeIdx];
    const dq = getTodayQuests(save);
    return {
      phase: game.phase,
      role: game.role,
      speedKey: game.speedKey,
      mapChoice: game.mapChoice,
      activeMap: game.activeMap,
      mapName: MAPS[game.activeMap].name,
      course: game.course,
      save,
      cloudSession,
      cloudSyncStatus,
      rankName: getRankName(save),
      coins: save.coins,
      vehicle: vehicleLabel(p.vehicle, game.role),
      combo: game.combo,
      cpm,
      acc,
      courseLabel: game.phase === "playing" || game.phase === "caught" || game.phase === "escaped"
        ? `${game.course.id} ${game.course.name}${game.speedKey === "insane" ? " · 很快" : ""}`
        : "准备",
      meaning: game.phase === "playing" ? (cur?.wordMeaning || "") : "F / J",
      tape: game.phase === "playing" ? tapeView() : [],
      questDone: dq.items.filter((q) => q.done).length,
      questTotal: dq.items.length,
      shopDot: hasAffordableShopItem(save),
      battle: (() => {
        const policeIdx = game.role === "police" ? game.tapeIdx : battle.foeTapeIdx;
        const thiefIdx = game.role === "thief" ? game.tapeIdx : battle.foeTapeIdx;
        const gap = Math.max(0, battle.chaseLead + thiefIdx - policeIdx);
        const thiefLeft = Math.max(0, battle.thiefGoal - thiefIdx);
        const racers = battle.room?.racers || [];
        const policeRacer = racers.find((r) => r.role === "police");
        const thiefRacer = racers.find((r) => r.role === "thief");
        return {
          active: battle.active,
          code: battle.code,
          statusText: battle.statusText,
          room: battle.room,
          countdown: battle.countdown,
          myRole: battle.myRole,
          foeRole: battle.foeRole,
          foeName: battle.foeName,
          roundNo: battle.roundNo,
          battleLen: battle.battleLen,
          chaseLead: battle.chaseLead,
          thiefGoal: battle.thiefGoal,
          policeName: policeRacer?.nickname || (battle.myRole === "police" ? (cloudSession?.nickname || "我") : battle.foeName),
          thiefName: thiefRacer?.nickname || (battle.myRole === "thief" ? (cloudSession?.nickname || "我") : battle.foeName),
          policeIdx,
          thiefIdx,
          gap,
          thiefLeft
        };
      })(),
      ui: { ...ui }
    };
  }

  function onKeyDown(e) {
    if (typeof e.getModifierState === "function") {
      ui.capsLock = e.getModifierState("CapsLock");
      emit();
    }
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (game.phase !== "playing" || uiLocked) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape" || e.code === "Escape") {
      backToMenu();
      return;
    }
    const mapped = CODE_MAP[e.code];
    let ch = null;
    if (mapped) {
      e.preventDefault();
      ch = e.shiftKey ? mapped.shift : mapped.normal;
    } else if (e.key && e.key.length === 1) {
      ch = e.key;
    }
    if (!ch) return;
    if (game.course.type === "chars" || game.course.type === "words" || game.course.type === "sentences") {
      ch = ch.toLowerCase();
    }
    handleKeyInput(ch, e.code);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    update(dt);
    drawScene();
    raf = requestAnimationFrame(loop);
  }

  const api = {
    getView,
    start() {
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("beforeunload", onUnload);
      document.addEventListener("visibilitychange", onVisibilityChange);
      lastTs = performance.now();
      raf = requestAnimationFrame(loop);
      if (cloudSession) syncWithCloudNow();
      if (battle.active) initBattle();
      emit();
    },
    destroy() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (raf) cancelAnimationFrame(raf);
      if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
      if (flashTimer) clearTimeout(flashTimer);
      if (impactTimer) clearTimeout(impactTimer);
      if (resultTimer) clearTimeout(resultTimer);
      stopBgm();
      stopBattlePoll();
    },
    setUiLocked(v) { uiLocked = !!v; },
    setRole(role) { game.role = role; emit(); },
    setSpeed(speed) { game.speedKey = speed; emit(); },
    setMap(map) {
      game.mapChoice = map;
      if (map !== "auto") game.activeMap = map;
      emit();
    },
    previewCourse(course) {
      if (game.phase === "menu" && game.mapChoice === "auto") {
        game.activeMap = course.mapId;
        emit();
      }
    },
    startGame,
    backToMenu,
    retry() { startGame(game.course.id); },
    nextCourse() {
      const nextId = Math.min(COURSES.length, game.course.id + 1);
      if (isCourseUnlocked(save, nextId)) startGame(nextId);
    },
    toggleCfg(key) {
      save.cfg[key] = !save.cfg[key];
      writeSave();
      if (key === "bgm") {
        if (save.cfg.bgm && game.phase === "playing") startBgm();
        else stopBgm();
      }
    },
    buyOrEquip(item) {
      const owned = save.unlockedItems.includes(item.id);
      const equipped = save.equipped[item.cat] === item.id;
      if (equipped) return null;
      if (owned) {
        save.equipped[item.cat] = item.id;
        sfx.hit(4);
        writeSave();
        onEvent?.({ type: "equip", title: `已换上「${item.name}」` });
        return "equipped";
      }
      if (!isItemReqMet(save, item) || save.coins < item.price) return null;
      save.coins -= item.price;
      save.unlockedItems.push(item.id);
      save.equipped[item.cat] = item.id;
      sfx.buy();
      writeSave(true);
      onEvent?.({ type: "buy", title: `买下了「${item.name}」并已穿戴！` });
      return "bought";
    },
    async login(payload) {
      const res = await authPlayer(payload);
      cloudSession = res.session;
      persistCloudSession(res.session);
      save = normalizeSave(res.save || save);
      persistSave(save);
      cloudSyncStatus = "已登录";
      sfx.buy();
      if (battle.active) initBattle();
      emit();
      return res;
    },
    logout() {
      persistCloudSession(null);
      cloudSession = null;
      cloudSyncStatus = "未登录";
      save = defaultSave();
      persistSave(save);
      emit();
    },
    syncNow() { return syncWithCloudNow(); },
    exportSave() {
      const blob = new Blob([JSON.stringify(save, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "键盘大追捕存档.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },
    importSave(file) {
      return new Promise((resolve, reject) => {
        if (!file) return resolve(false);
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result || ""));
            if (!parsed || typeof parsed !== "object" || !("coins" in parsed || "wins" in parsed || "totalKeys" in parsed)) {
              reject(new Error("这个文件不是有效的游戏存档"));
              return;
            }
            save = normalizeSave(parsed);
            writeSave(true);
            resolve(true);
          } catch (err) {
            reject(err);
          }
        };
        reader.readAsText(file);
      });
    },
    clearSave() {
      save = defaultSave();
      writeSave(true);
    },
    async swapBattleRole() {
      const data = await battleRequest(cloudSession, { action: "swap", code: battle.code });
      renderBattleRoom(data);
    },
    async startBattle() {
      const data = await battleRequest(cloudSession, { action: "start", code: battle.code });
      renderBattleRoom(data);
    },
    async rematchBattle(swap = true) {
      const data = await battleRequest(cloudSession, { action: "rematch", code: battle.code, swap });
      renderBattleRoom(data);
    }
  };

  function onUnload() {
    if (cloudSession) {
      try { pushCloudSave(cloudSession, GAME_ID, save, getCloudSummary(save), true).catch(() => {}); } catch (_) {}
    }
  }

  async function initBattle() {
    if (!battle.active) return;
    game.phase = "battle";
    if (!cloudSession) {
      battle.statusText = "好友喊你来追捕，先登录再进房间";
      emit();
      return;
    }
    try {
      const data = await battleRequest(cloudSession, { action: "join", code: battle.code });
      renderBattleRoom(data);
    } catch (err) {
      try {
        await pollBattle();
      } catch (_) {
        battle.statusText = err.message || "进不去这个房间";
        emit();
        return;
      }
    }
    if (!battle.pollTimer) {
      setBattlePollInterval(battle.room?.status === "finished" ? 1000 : 500);
    }
  }

  return api;
}
