import {
  loadCloudSession,
  saveCloudSession as persistCloudSession,
  authPlayer,
  fetchAuthChallenge,
  fetchCloudSave,
  pushCloudSave,
  fetchLeaderboard,
  battleRequest,
  fetchBattle,
  registerArcadePWA
} from "../../shared/arcade-sdk.js";

(() => {
  "use strict";
  const GAME_ID = "typing";

  // ==================== 1. 赛道、关卡、警衔、商店与勋章配置 ====================
  const TRACK_UNITS = 2800;

  const MAPS = {
    playground: { id: "playground", name: "操场", charScale: 0.78, worldMul: 1.0, laps: 3 },
    beach:      { id: "beach",      name: "海滨", charScale: 0.86, worldMul: 2.6, laps: 1 },
    night:      { id: "night",      name: "夜路", charScale: 0.80, worldMul: 2.5, laps: 1 },
    desert:     { id: "desert",     name: "峡谷", charScale: 0.85, worldMul: 2.6, laps: 1 },
    snow:       { id: "snow",       name: "冰雪", charScale: 0.74, worldMul: 1.0, laps: 3 },
    future:     { id: "future",     name: "高架", charScale: 0.84, worldMul: 2.6, laps: 1 }
  };

  const RANKS = [
    { minWins: 0,  name: "见习小警官" },
    { minWins: 2,  name: "巡逻警员" },
    { minWins: 5,  name: "飞车警探" },
    { minWins: 10, name: "王牌警长" },
    { minWins: 20, name: "键盘大英雄" }
  ];

  const SPEED_COIN_MUL = {
    easy: 0.6,
    normal: 1.0,
    fast: 1.5,
    insane: 2.2
  };

  const STAR_CHEST_REWARDS = { 1: 15, 2: 25, 3: 45 };

  const SHOP_ITEMS = [
    // 头饰
    { id: "hat_cap",    cat: "hat", name: "经典警帽",     desc: "威风凛凛的小警官标配",     price: 0 },
    { id: "hat_cowboy", cat: "hat", name: "西部牛仔帽",   desc: "大檐棕帽，追捕自带西部范", price: 80 },
    { id: "hat_astro",  cat: "hat", name: "宇航员头盔",   desc: "酷炫太空面罩，像未来战士", price: 220 },
    { id: "hat_dino",   cat: "hat", name: "霸王龙连帽",   desc: "戴上绿色恐龙头套吓跑小偷", price: 380, req: { type: "wins", val: 5, label: "需累计破案 5 次" } },
    { id: "hat_crown",  cat: "hat", name: "黄金小皇冠",   desc: "闪闪发光的打字小冠军",     price: 600, req: { type: "stars", val: 12, label: "需累计集齐 12 颗星" } },
    // 座驾涂装
    { id: "car_classic", cat: "car", name: "经典蓝白涂装", desc: "最经典的巡逻警车配色",     price: 0 },
    { id: "car_flame",   cat: "car", name: "烈焰超跑涂装", desc: "火红车身 + 闪电拉花",      price: 120 },
    { id: "car_dino",    cat: "car", name: "恐龙装甲涂装", desc: "丛林绿迷彩 + 恐龙背刺",    price: 320, req: { type: "combo", val: 12, label: "需达成过 12 连击" } },
    { id: "car_gold",    cat: "car", name: "黄金战车涂装", desc: "土豪金炫酷座驾，全场最亮", price: 750, req: { type: "stars", val: 15, label: "需累计集齐 15 颗星" } },
    // 跟随宠物
    { id: "pet_none",  cat: "pet", name: "独自出动",     desc: "不带宠物伙伴",                 price: 0 },
    { id: "pet_shiba", cat: "pet", name: "警犬小柴",     desc: "戴红领巾的柴犬紧跟你奔跑！",   price: 100 },
    { id: "pet_dino",  cat: "pet", name: "迷你小恐龙",   desc: "绿油油的小霸王龙蹦蹦跳跳跟着", price: 280, req: { type: "courses", val: 3, label: "需通关 3 个不同关卡" } },
    { id: "pet_robot", cat: "pet", name: "悬浮小机器人", desc: "编程小助手，喷蓝光陪你飞驰！", price: 650, req: { type: "course_id", val: 5, label: "通关单词关" } }
  ];

  const BADGES = [
    { id: "first_win",  name: "首战告捷",   desc: "成功通关 1 次" },
    { id: "combo_12",   name: "飞车警探",   desc: "达成 12 连击开警车" },
    { id: "combo_20",   name: "王牌飞行员", desc: "达成 20 连击开直升机" },
    { id: "perfect",    name: "神枪手",     desc: "零失误赢得一局" },
    { id: "rich_100",   name: "存钱小能手", desc: "累计赚到 100 金币" },
    { id: "rich_1000",  name: "金币大亨",   desc: "累计赚到 1000 金币" },
    { id: "all_clear",  name: "全关大满贯", desc: "全部关卡通关" },
    { id: "insane_win", name: "光速手速王", desc: "在变态快模式下赢得一局" }
  ];

  const SYMBOL_TIPS = {
    "(": "Shift + 9",
    ")": "Shift + 0",
    "[": "左方括号",
    "]": "右方括号",
    "{": "Shift + [",
    "}": "Shift + ]",
    "=": "等于号",
    "+": "Shift + =",
    "-": "减号",
    ";": "分号",
    ":": "Shift + ;",
    ",": "逗号",
    ".": "句号"
  };

  const CODE_WORDS = [
    { w: "go", m: "出发" },
    { w: "hi", m: "你好" },
    { w: "if", m: "如果(条件判断)" },
    { w: "for", m: "循环(重复执行)" },
    { w: "bot", m: "机器人" },
    { w: "bug", m: "程序里的小虫子" },
    { w: "run", m: "运行程序" },
    { w: "var", m: "变量盒子" },
    { w: "def", m: "定义函数" },
    { w: "cat", m: "小猫" },
    { w: "dog", m: "小狗" },
    { w: "code", m: "代码" },
    { w: "loop", m: "循环圈" },
    { w: "play", m: "开始玩" },
    { w: "jump", m: "跳起来" },
    { w: "true", m: "对的 / 真" },
    { w: "star", m: "星星" },
    { w: "print", m: "打印输出" },
    { w: "hello", m: "你好世界" },
    { w: "robot", m: "超级机器人" }
  ];

  const HOME_KEYS = ["a", "s", "d", "f", "g", "h", "j", "k", "l", ";"];
  const TOP_KEYS = ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"];
  const BOTTOM_KEYS = ["z", "x", "c", "v", "b", "n", "m"];
  const HOME_CODES = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon"];
  const TOP_CODES = ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP"];
  const BOTTOM_CODES = ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM"];
  const SHORT_WORDS = CODE_WORDS.filter((item) => item.w.length <= 4);
  const SENTENCES = [
    { s: "i can run", m: "我会跑" },
    { s: "the cat is fat", m: "这只猫很胖" },
    { s: "we like to play", m: "我们喜欢玩" },
    { s: "look at the dog", m: "看那只狗" },
    { s: "go to the park", m: "去公园" },
    { s: "i see a red car", m: "我看见一辆红车" },
    { s: "the sun is hot", m: "太阳很热" },
    { s: "open the door", m: "开门" }
  ];

  const COURSES = [
    {
      id: 1,
      name: "基准键",
      mapId: "playground",
      keysLabel: "A S D F G H J K L ;",
      type: "chars",
      focusCodes: HOME_CODES,
      pool: HOME_KEYS
    },
    {
      id: 2,
      name: "上排",
      mapId: "beach",
      keysLabel: "基准键 + Q W E R T Y U I O P",
      type: "chars",
      focusCodes: HOME_CODES.concat(TOP_CODES),
      pool: HOME_KEYS.concat(TOP_KEYS)
    },
    {
      id: 3,
      name: "下排",
      mapId: "night",
      keysLabel: "基准键 + Z X C V B N M",
      type: "chars",
      focusCodes: HOME_CODES.concat(BOTTOM_CODES),
      pool: HOME_KEYS.concat(BOTTOM_KEYS)
    },
    {
      id: 4,
      name: "字母",
      mapId: "desert",
      keysLabel: "A-Z",
      type: "chars",
      focusCodes: null,
      pool: "abcdefghijklmnopqrstuvwxyz".split("")
    },
    {
      id: 5,
      name: "单词",
      mapId: "future",
      keysLabel: "go hi cat dog code",
      type: "words",
      focusCodes: null,
      pool: SHORT_WORDS
    },
    {
      id: 6,
      name: "句子",
      mapId: "beach",
      keysLabel: "i can run / the cat is fat",
      type: "sentences",
      focusCodes: null,
      pool: SENTENCES
    },
    {
      id: 7,
      name: "数字",
      mapId: "snow",
      keysLabel: "0 1 2 3 4 5 6 7 8 9",
      type: "symbols",
      focusCodes: ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0"],
      pool: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]
    },
    {
      id: 8,
      name: "符号",
      mapId: "snow",
      keysLabel: "- = [ ] ; , .",
      type: "symbols",
      focusCodes: ["Minus", "Equal", "BracketLeft", "BracketRight", "Semicolon", "Comma", "Period"],
      pool: ["-", "=", "[", "]", ";", ",", "."]
    },
    {
      id: 9,
      name: "组合键",
      mapId: "future",
      keysLabel: "+ ( ) { } :",
      type: "symbols",
      focusCodes: ["Equal", "Digit9", "Digit0", "BracketLeft", "BracketRight", "Semicolon", "ShiftLeft", "ShiftRight"],
      pool: ["+", "(", ")", "{", "}", ":"]
    }
  ];

  // ==================== 2. 实体键盘布局与物理键位映射 ====================
  const FINGER_NAMES = {
    lp: { name: "左手小指", hand: "left" },
    lr: { name: "左手无名指", hand: "left" },
    lm: { name: "左手中指", hand: "left" },
    li: { name: "左手食指", hand: "left" },
    ri: { name: "右手食指", hand: "right" },
    rm: { name: "右手中指", hand: "right" },
    rr: { name: "右手无名指", hand: "right" },
    rp: { name: "右手小指", hand: "right" },
    th: { name: "大拇指", hand: "both" }
  };

  const KB_ROWS = [
    [
      { code: "Backquote", label: "`", shift: "~", f: "lp" },
      { code: "Digit1", label: "1", shift: "!", f: "lp" },
      { code: "Digit2", label: "2", shift: "@", f: "lr" },
      { code: "Digit3", label: "3", shift: "#", f: "lm" },
      { code: "Digit4", label: "4", shift: "$", f: "li" },
      { code: "Digit5", label: "5", shift: "%", f: "li" },
      { code: "Digit6", label: "6", shift: "^", f: "ri" },
      { code: "Digit7", label: "7", shift: "&", f: "ri" },
      { code: "Digit8", label: "8", shift: "*", f: "rm" },
      { code: "Digit9", label: "9", shift: "(", f: "rr" },
      { code: "Digit0", label: "0", shift: ")", f: "rp" },
      { code: "Minus", label: "-", shift: "_", f: "rp" },
      { code: "Equal", label: "=", shift: "+", f: "rp" },
      { code: "Backspace", label: "退格", cls: "w-18", f: "rp" }
    ],
    [
      { code: "Tab", label: "Tab", cls: "w-15", f: "lp" },
      { code: "KeyQ", label: "Q", ch: "q", f: "lp" },
      { code: "KeyW", label: "W", ch: "w", f: "lr" },
      { code: "KeyE", label: "E", ch: "e", f: "lm" },
      { code: "KeyR", label: "R", ch: "r", f: "li" },
      { code: "KeyT", label: "T", ch: "t", f: "li" },
      { code: "KeyY", label: "Y", ch: "y", f: "ri" },
      { code: "KeyU", label: "U", ch: "u", f: "ri" },
      { code: "KeyI", label: "I", ch: "i", f: "rm" },
      { code: "KeyO", label: "O", ch: "o", f: "rr" },
      { code: "KeyP", label: "P", ch: "p", f: "rp" },
      { code: "BracketLeft", label: "[", shift: "{", f: "rp" },
      { code: "BracketRight", label: "]", shift: "}", f: "rp" },
      { code: "Backslash", label: "\\", shift: "|", cls: "w-15", f: "rp" }
    ],
    [
      { code: "CapsLock", label: "Caps", cls: "w-18", f: "lp" },
      { code: "KeyA", label: "A", ch: "a", f: "lp" },
      { code: "KeyS", label: "S", ch: "s", f: "lr" },
      { code: "KeyD", label: "D", ch: "d", f: "lm" },
      { code: "KeyF", label: "F", ch: "f", f: "li", bump: true },
      { code: "KeyG", label: "G", ch: "g", f: "li" },
      { code: "KeyH", label: "H", ch: "h", f: "ri" },
      { code: "KeyJ", label: "J", ch: "j", f: "ri", bump: true },
      { code: "KeyK", label: "K", ch: "k", f: "rm" },
      { code: "KeyL", label: "L", ch: "l", f: "rr" },
      { code: "Semicolon", label: ";", shift: ":", f: "rp" },
      { code: "Quote", label: "'", shift: '"', f: "rp" },
      { code: "Enter", label: "回车", cls: "w-22", f: "rp" }
    ],
    [
      { code: "ShiftLeft", label: "Shift", cls: "w-22", f: "lp" },
      { code: "KeyZ", label: "Z", ch: "z", f: "lp" },
      { code: "KeyX", label: "X", ch: "x", f: "lr" },
      { code: "KeyC", label: "C", ch: "c", f: "lm" },
      { code: "KeyV", label: "V", ch: "v", f: "li" },
      { code: "KeyB", label: "B", ch: "b", f: "li" },
      { code: "KeyN", label: "N", ch: "n", f: "ri" },
      { code: "KeyM", label: "M", ch: "m", f: "ri" },
      { code: "Comma", label: ",", shift: "<", f: "rm" },
      { code: "Period", label: ".", shift: ">", f: "rr" },
      { code: "Slash", label: "/", shift: "?", f: "rp" },
      { code: "ShiftRight", label: "Shift", cls: "w-22", f: "rp" }
    ],
    [
      { code: "Space", label: "空格 Space", ch: " ", cls: "w-space", f: "th" }
    ]
  ];

  const CHAR_MAP = {};
  const CODE_MAP = {};
  KB_ROWS.forEach((row) => {
    row.forEach((k) => {
      if (k.ch) {
        CHAR_MAP[k.ch] = { code: k.code, f: k.f, shift: false, disp: k.ch === " " ? "空格" : k.label };
        CODE_MAP[k.code] = { normal: k.ch, shift: /^[a-z]$/.test(k.ch) ? k.ch.toUpperCase() : k.ch };
        if (/^[a-z]$/.test(k.ch)) {
          CHAR_MAP[k.ch.toUpperCase()] = { code: k.code, f: k.f, shift: true, disp: k.label };
        }
      } else if (k.label.length === 1) {
        CHAR_MAP[k.label] = { code: k.code, f: k.f, shift: false, disp: k.label };
        CODE_MAP[k.code] = { normal: k.label, shift: k.shift || k.label };
      }
      if (k.shift) {
        CHAR_MAP[k.shift] = { code: k.code, f: k.f, shift: true, disp: k.shift };
      }
    });
  });

  // ==================== 3. 存档、云端同步与每日任务系统 ====================
  const SAVE_KEY = "kidarcade_typing_v1";

  const DAILY_QUEST_POOLS = {
    practice: [
      { id: "keys_80",  title: "打对 80 个键",  target: 80,  reward: 25 },
      { id: "keys_120", title: "打对 120 个键", target: 120, reward: 35 }
    ],
    skill: [
      { id: "combo_12",  title: "达成 12 连击",      target: 1, reward: 30 },
      { id: "acc_92",    title: "正确率 92% 赢一局",    target: 1, reward: 30 },
      { id: "perfect_1", title: "零失误赢一局",         target: 1, reward: 40 }
    ],
    challenge: [
      { id: "wins_2",       title: "赢 2 局",                   target: 2, reward: 35 },
      { id: "hard_course",  title: "玩数字或符号关",   target: 1, reward: 35 },
      { id: "speed_normal", title: "普通或更快赢一局",         target: 1, reward: 40 }
    ]
  };

  function getTodayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function buildDailyQuestsForDate(dateStr) {
    let seed = 0;
    for (let i = 0; i < dateStr.length; i++) {
      seed = (seed * 31 + dateStr.charCodeAt(i)) >>> 0;
    }
    const p = DAILY_QUEST_POOLS.practice[seed % DAILY_QUEST_POOLS.practice.length];
    const s = DAILY_QUEST_POOLS.skill[(seed >> 2) % DAILY_QUEST_POOLS.skill.length];
    const c = DAILY_QUEST_POOLS.challenge[(seed >> 4) % DAILY_QUEST_POOLS.challenge.length];
    return {
      date: dateStr,
      items: [p, s, c].map((q) => ({ ...q, prog: 0, done: false }))
    };
  }

  function defaultSave() {
    return {
      wins: 0,
      totalKeys: 0,
      bestCombo: 0,
      coins: 0,
      totalCoinsEarned: 0,
      clearedCourses: [],
      courseStars: {},
      claimedStarChests: {},
      dailyQuests: buildDailyQuestsForDate(getTodayStr()),
      mistakes: {},
      unlockedItems: ["hat_cap", "car_classic", "pet_none"],
      equipped: { hat: "hat_cap", car: "car_classic", pet: "pet_none" },
      badges: [],
      cfg: { bgm: true, sfx: true, voice: true, hints: true }
    };
  }

  function normalizeSave(parsed) {
    const def = defaultSave();
    if (!parsed || typeof parsed !== "object") return def;
    const courseStars = parsed.courseStars && typeof parsed.courseStars === "object" ? { ...parsed.courseStars } : {};
    const claimedStarChests = parsed.claimedStarChests && typeof parsed.claimedStarChests === "object"
      ? { ...parsed.claimedStarChests }
      : { ...courseStars };
    const clearedCourses = Array.isArray(parsed.clearedCourses) ? parsed.clearedCourses.slice() : [];
    const today = getTodayStr();
    const dq = parsed.dailyQuests && parsed.dailyQuests.date === today && Array.isArray(parsed.dailyQuests.items)
      ? parsed.dailyQuests
      : buildDailyQuestsForDate(today);
    return {
      ...def,
      ...parsed,
      equipped: { ...def.equipped, ...(parsed.equipped || {}) },
      cfg: { ...def.cfg, ...(parsed.cfg || {}) },
      courseStars,
      claimedStarChests,
      dailyQuests: dq,
      mistakes: parsed.mistakes || {},
      clearedCourses,
      unlockedItems: Array.from(new Set([...def.unlockedItems, ...(parsed.unlockedItems || [])])),
      badges: Array.isArray(parsed.badges) ? parsed.badges : []
    };
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) return normalizeSave(JSON.parse(raw));
    } catch (_) {}
    return defaultSave();
  }

  function saveCloudSession(session) {
    cloudSession = session;
    persistCloudSession(session);
  }

  let save = loadSave();
  let cloudSession = loadCloudSession();
  let cloudSyncStatus = cloudSession ? "已登录，等待同步" : "未登录";
  let cloudSyncTimer = null;

  const BATTLE_LEN = 40;
  const battleCodeParam = String(new URLSearchParams(location.search).get("battle") || "").trim().toUpperCase();
  const battle = {
    active: !!battleCodeParam && battleCodeParam !== "1",
    code: battleCodeParam && battleCodeParam !== "1" ? battleCodeParam : "",
    seed: 1,
    started: false,
    pollTimer: null,
    foeProgress: 0,
    rng: null
  };

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6D2B79F5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rand() {
    return battle.active && battle.rng ? battle.rng() : Math.random();
  }

  function ensureDailyQuests() {
    const today = getTodayStr();
    if (!save.dailyQuests || save.dailyQuests.date !== today || !Array.isArray(save.dailyQuests.items)) {
      save.dailyQuests = buildDailyQuestsForDate(today);
    }
    return save.dailyQuests;
  }

  function updateDailyQuestsAfterRound({ hits, misses, acc, maxCombo, playerWon, courseId, speedKey }) {
    const dq = ensureDailyQuests();
    const newlyDone = [];
    for (const q of dq.items) {
      if (q.done) continue;
      if (q.id === "keys_80" || q.id === "keys_120") {
        q.prog = Math.min(q.target, (q.prog || 0) + hits);
      } else if (q.id === "combo_12") {
        if (maxCombo >= 12) q.prog = 1;
      } else if (q.id === "acc_92") {
        if (playerWon && acc >= 92) q.prog = 1;
      } else if (q.id === "perfect_1") {
        if (playerWon && misses === 0 && hits >= 15) q.prog = 1;
      } else if (q.id === "wins_2") {
        if (playerWon) q.prog = Math.min(q.target, (q.prog || 0) + 1);
      } else if (q.id === "hard_course") {
        if (courseId >= 7) q.prog = 1;
      } else if (q.id === "speed_normal") {
        if (playerWon && (speedKey === "normal" || speedKey === "fast" || speedKey === "insane")) q.prog = 1;
      }
      if (q.prog >= q.target) {
        q.done = true;
        newlyDone.push(q);
      }
    }
    return newlyDone;
  }

  function getTotalStars() {
    return Object.values(save.courseStars || {}).reduce((sum, v) => sum + (Number(v) || 0), 0);
  }

  function isItemReqMet(it) {
    if (!it.req) return true;
    const r = it.req;
    if (r.type === "wins") return save.wins >= r.val;
    if (r.type === "stars") return getTotalStars() >= r.val;
    if (r.type === "combo") return save.bestCombo >= r.val;
    if (r.type === "courses") return save.clearedCourses.length >= r.val;
    if (r.type === "course_id") return save.clearedCourses.includes(r.val);
    return true;
  }

  function getCloudSummary() {
    return {
      stars: getTotalStars(),
      wins: save.wins || 0,
      bestScore: save.bestCombo || 0,
      rankName: getRankName()
    };
  }

  function pushSaveToCloud(immediate = false) {
    if (!cloudSession) return;
    const doSend = () => {
      cloudSyncTimer = null;
      const curSession = cloudSession;
      if (!curSession) return;
      pushCloudSave(curSession, GAME_ID, save, getCloudSummary(), false)
        .then(() => {
          cloudSyncStatus = `已自动同步 (${new Date().toLocaleTimeString("zh-CN", { hour12: false })})`;
          updateSaveStatusText();
        })
        .catch((err) => {
          cloudSyncStatus = err?.message ? `同步异常：${err.message}` : "离线模式（联网后自动同步）";
          updateSaveStatusText();
        });
    };
    if (immediate) {
      if (cloudSyncTimer) { clearTimeout(cloudSyncTimer); cloudSyncTimer = null; }
      doSend();
    } else if (!cloudSyncTimer) {
      cloudSyncTimer = setTimeout(doSend, 900);
    }
  }

  function writeSave(immediate = false) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
    pushSaveToCloud(immediate);
  }

  function calcSaveScore(s) {
    return (s.totalKeys || 0) + (s.wins || 0) * 100 + (s.totalCoinsEarned || 0) + (s.unlockedItems?.length || 0) * 50;
  }

  async function syncWithCloudNow(showMsg = false) {
    if (!cloudSession) return false;
    try {
      const data = await fetchCloudSave(cloudSession, GAME_ID);
      if (!data) return false;
      const remoteNorm = normalizeSave(data.save || {});
      if (calcSaveScore(remoteNorm) >= calcSaveScore(save)) {
        save = remoteNorm;
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
      } else {
        pushSaveToCloud(true);
      }
      cloudSyncStatus = `已同步到云端 (${new Date().toLocaleTimeString("zh-CN", { hour12: false })})`;
      renderCourses();
      syncToolbar();
      updateSaveStatusText();
      if (showMsg) showCloudActionMsg("同步成功！进度已保存到 Cloudflare 云端。", true);
      return true;
    } catch (err) {
      cloudSyncStatus = err?.message || "当前离线（本地进度已保存）";
      if (showMsg) showCloudActionMsg(cloudSyncStatus, false);
      updateSaveStatusText();
      return false;
    }
  }

  function getRankName() {
    let name = RANKS[0].name;
    for (const r of RANKS) {
      if (save.wins >= r.minWins) name = r.name;
    }
    return name;
  }

  function hasAffordableShopItem() {
    return SHOP_ITEMS.some((it) => !save.unlockedItems.includes(it.id) && isItemReqMet(it) && save.coins >= it.price);
  }

  function unlockBadge(id) {
    if (!save.badges.includes(id)) {
      save.badges.push(id);
      return BADGES.find((b) => b.id === id) || null;
    }
    return null;
  }

  // ==================== 4. 音频引擎 ====================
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

  const sfx = {
    hit(combo) {
      if (!save.cfg.sfx) return;
      initAudio();
      const notes = [523, 587, 659, 784, 880, 1046];
      const f = notes[Math.min(combo, notes.length - 1)];
      tone(f, 0.08, "triangle", 0.12, f * 1.12);
    },
    coin() {
      if (!save.cfg.sfx) return;
      initAudio();
      tone(988, 0.07, "sine", 0.14);
      tone(1319, 0.14, "sine", 0.14, null, 0.06);
    },
    turbo() {
      if (!save.cfg.sfx) return;
      initAudio();
      tone(280, 0.28, "sawtooth", 0.10, 920);
      tone(560, 0.22, "triangle", 0.10, 1280, 0.06);
    },
    boxOpen() {
      if (!save.cfg.sfx) return;
      initAudio();
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.09, "square", 0.07, null, i * 0.055));
    },
    freeze() {
      if (!save.cfg.sfx) return;
      initAudio();
      tone(1400, 0.25, "sine", 0.12, 420);
    },
    bikeBell() {
      if (!save.cfg.sfx) return;
      initAudio();
      tone(1560, 0.12, "sine", 0.15);
      tone(1560, 0.16, "sine", 0.15, null, 0.13);
    },
    siren() {
      if (!save.cfg.sfx) return;
      initAudio();
      tone(660, 0.2, "sawtooth", 0.08, 960);
      tone(960, 0.22, "sawtooth", 0.08, 660, 0.2);
    },
    heli() {
      if (!save.cfg.sfx) return;
      initAudio();
      [440, 554, 659, 880, 1108].forEach((f, i) => tone(f, 0.14, "triangle", 0.12, null, i * 0.07));
    },
    slip() {
      if (!save.cfg.sfx) return;
      initAudio();
      tone(420, 0.18, "sawtooth", 0.11, 130);
      tone(150, 0.12, "triangle", 0.12, 90, 0.16);
    },
    buy() {
      if (!save.cfg.sfx) return;
      initAudio();
      [659, 880, 1175].forEach((f, i) => tone(f, 0.15, "triangle", 0.14, null, i * 0.08));
    },
    win() {
      if (!save.cfg.sfx) return;
      initAudio();
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, "triangle", 0.14, null, i * 0.09));
    },
    lose() {
      if (!save.cfg.sfx) return;
      initAudio();
      [392, 349, 311, 261].forEach((f, i) => tone(f, 0.26, "sawtooth", 0.08, null, i * 0.14));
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

  // ==================== 5. 6 大超长赛道几何引擎 ====================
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

  // ==================== 6. 游戏状态 ====================
  const RIVAL_SPEEDS = {
    easy: 23,    // 约 100 秒跑完全程，非常适合 6.5 岁孩子
    normal: 39,
    fast: 58,
    insane: 118  // 地狱变态快！约 20 秒飙完全程，全程无减速！
  };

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
    shopTab: "hat",
    accountTab: "profile",
    authMode: "login",
    viewW: 1200,
    viewH: 400,
    dpr: 1
  };

  // ==================== 7. DOM 与高清画布 ====================
  const stageFrame = document.getElementById("stage-frame");
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const el = {
    menuOverlay: document.getElementById("menu-overlay"),
    resultOverlay: document.getElementById("result-overlay"),
    courseGrid: document.getElementById("course-grid"),
    capsWarn: document.getElementById("caps-warn"),
    hudRank: document.getElementById("hud-rank"),
    hudCoins: document.getElementById("hud-coins"),
    hudMap: document.getElementById("hud-map"),
    hudVehicle: document.getElementById("hud-vehicle"),
    hudCombo: document.getElementById("hud-combo"),
    hudCpm: document.getElementById("hud-cpm"),
    hudAcc: document.getElementById("hud-acc"),
    btnAccount: document.getElementById("btn-account"),
    hudPlayerName: document.getElementById("hud-player-name"),
    btnQuests: document.getElementById("btn-quests"),
    hudQuestCount: document.getElementById("hud-quest-count"),
    btnShop: document.getElementById("btn-shop"),
    btnCoinShop: document.getElementById("btn-coin-shop"),
    shopDot: document.getElementById("shop-dot"),
    btnBgm: document.getElementById("btn-bgm"),
    btnSfx: document.getElementById("btn-sfx"),
    btnVoice: document.getElementById("btn-voice"),
    btnHints: document.getElementById("btn-hints"),
    btnRecord: document.getElementById("btn-record"),
    btnHome: document.getElementById("btn-home"),
    btnQuit: document.getElementById("btn-quit"),
    playingCourse: document.getElementById("playing-course"),
    playingMeaning: document.getElementById("playing-meaning"),
    tapeTrack: document.getElementById("tape-track"),
    fingerBadge: document.getElementById("finger-badge"),
    keyboardBoard: document.getElementById("keyboard-board"),
    virtualKeyboard: document.getElementById("virtual-keyboard"),
    resultStamp: document.getElementById("result-stamp"),
    resStars: document.getElementById("res-stars"),
    resultTitle: document.getElementById("result-title"),
    resultSub: document.getElementById("result-sub"),
    resRewardLine: document.getElementById("res-reward-line"),
    resCpm: document.getElementById("res-cpm"),
    resAcc: document.getElementById("res-acc"),
    resCombo: document.getElementById("res-combo"),
    resTime: document.getElementById("res-time"),
    btnBackMenu: document.getElementById("btn-back-menu"),
    btnResShop: document.getElementById("btn-res-shop"),
    btnRetry: document.getElementById("btn-retry"),
    btnNext: document.getElementById("btn-next"),
    shopModal: document.getElementById("shop-modal"),
    shopCoins: document.getElementById("shop-coins"),
    shopTabs: document.getElementById("shop-tabs"),
    shopGrid: document.getElementById("shop-grid"),
    btnCloseShop: document.getElementById("btn-close-shop"),
    btnShopOk: document.getElementById("btn-shop-ok"),
    questModal: document.getElementById("quest-modal"),
    questDateLabel: document.getElementById("quest-date-label"),
    questList: document.getElementById("quest-list"),
    btnCloseQuest: document.getElementById("btn-close-quest"),
    btnQuestOk: document.getElementById("btn-quest-ok"),
    accountModal: document.getElementById("account-modal"),
    accountTabs: document.getElementById("account-tabs"),
    accountPanelProfile: document.getElementById("account-panel-profile"),
    accountPanelLeaderboard: document.getElementById("account-panel-leaderboard"),
    accountLoggedOut: document.getElementById("account-logged-out"),
    accountLoggedIn: document.getElementById("account-logged-in"),
    authModeTabs: document.getElementById("auth-mode-tabs"),
    authNickname: document.getElementById("auth-nickname"),
    authPin: document.getElementById("auth-pin"),
    authMergeWrap: document.getElementById("auth-merge-wrap"),
    authMergeLocal: document.getElementById("auth-merge-local"),
    authMsg: document.getElementById("auth-msg"),
    btnAuthSubmit: document.getElementById("btn-auth-submit"),
    cloudNickname: document.getElementById("cloud-nickname"),
    cloudSyncDetail: document.getElementById("cloud-sync-detail"),
    cloudRankTag: document.getElementById("cloud-rank-tag"),
    cloudActionMsg: document.getElementById("cloud-action-msg"),
    btnCloudSyncNow: document.getElementById("btn-cloud-sync-now"),
    btnCloudLogout: document.getElementById("btn-cloud-logout"),
    btnRefreshLb: document.getElementById("btn-refresh-lb"),
    lbList: document.getElementById("lb-list"),
    btnCloseAccount: document.getElementById("btn-close-account"),
    recordModal: document.getElementById("record-modal"),
    recRank: document.getElementById("rec-rank"),
    recWins: document.getElementById("rec-wins"),
    recCombo: document.getElementById("rec-combo"),
    recBadges: document.getElementById("rec-badges"),
    recWeak: document.getElementById("rec-weak"),
    btnCloseRecord: document.getElementById("btn-close-record"),
    btnRecordOk: document.getElementById("btn-record-ok"),
    btnClearRecord: document.getElementById("btn-clear-record"),
    saveStatus: document.getElementById("save-status"),
    btnExportSave: document.getElementById("btn-export-save"),
    btnImportSave: document.getElementById("btn-import-save"),
    importSaveInput: document.getElementById("import-save-input"),
    authCaptchaQuestion: document.getElementById("auth-captcha-question"),
    authCaptcha: document.getElementById("auth-captcha"),
    btnRefreshAuthCaptcha: document.getElementById("btn-refresh-auth-captcha"),
    battleOverlay: document.getElementById("battle-overlay"),
    battleCode: document.getElementById("battle-code"),
    battleStatus: document.getElementById("battle-status"),
    battleRacers: document.getElementById("battle-racers"),
    btnBattleStart: document.getElementById("btn-battle-start"),
    battleHud: document.getElementById("battle-hud"),
    battleMeProgress: document.getElementById("battle-me-progress"),
    battleFoeName: document.getElementById("battle-foe-name"),
    battleFoeProgress: document.getElementById("battle-foe-progress")
  };

  function syncCanvasSize() {
    const w = Math.max(320, Math.floor(stageFrame.clientWidth));
    const h = Math.max(240, Math.floor(stageFrame.clientHeight));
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

  const keyNodes = {};

  function buildKeyboard() {
    el.virtualKeyboard.innerHTML = "";
    KB_ROWS.forEach((row) => {
      const rDiv = document.createElement("div");
      rDiv.className = "kb-row";
      row.forEach((k) => {
        const d = document.createElement("div");
        d.className = `kb-key ${k.cls || ""} ${k.bump ? "bump" : ""}`.trim();
        d.dataset.f = k.f;
        if (k.shift) {
          d.innerHTML = `<span class="sub">${k.shift}</span><span>${k.label}</span>`;
        } else {
          d.textContent = k.label;
        }
        rDiv.appendChild(d);
        keyNodes[k.code] = d;
      });
      el.virtualKeyboard.appendChild(rDiv);
    });
  }

  function applyRowFocus() {
    const focus = game.phase === "playing" && save.cfg.hints ? game.course.focusCodes : null;
    Object.entries(keyNodes).forEach(([code, node]) => {
      if (!focus) node.classList.remove("dimmed");
      else node.classList.toggle("dimmed", !focus.includes(code));
    });
  }

  function renderStarsHtml(count) {
    return [1, 2, 3].map((i) => `<span class="${i <= count ? "lit" : ""}">★</span>`).join("");
  }

  function isCourseUnlocked(courseId) {
    if (courseId <= 1) return true;
    return save.clearedCourses.includes(courseId - 1) || (save.courseStars[courseId - 1] || 0) > 0;
  }

  function renderCourses() {
    el.courseGrid.innerHTML = "";
    COURSES.forEach((c) => {
      const stars = save.courseStars[c.id] || 0;
      const unlocked = isCourseUnlocked(c.id);
      const mapName = MAPS[c.mapId].name;
      const btn = document.createElement("button");
      btn.className = `course-card${unlocked ? "" : " locked"}`;
      btn.disabled = !unlocked;
      btn.innerHTML = `
        <div class="course-top">
          <span>${c.id} ${c.name}</span>
          <span class="course-stars">${unlocked ? renderStarsHtml(stars) : "未解锁"}</span>
        </div>
        <div class="course-keys">${c.keysLabel}</div>
      `;
      btn.addEventListener("mouseenter", () => {
        if (unlocked && game.phase === "menu" && game.mapChoice === "auto") {
          game.activeMap = c.mapId;
          el.hudMap.textContent = mapName;
        }
      });
      btn.addEventListener("click", () => {
        if (unlocked) startGame(c.id);
      });
      el.courseGrid.appendChild(btn);
    });
  }

  function syncToolbar() {
    el.hudRank.textContent = getRankName();
    el.hudCoins.textContent = String(save.coins);
    el.shopDot.classList.toggle("hidden", !hasAffordableShopItem());
    if (el.hudPlayerName && el.btnAccount) {
      el.hudPlayerName.textContent = cloudSession ? cloudSession.nickname : "登录";
      el.btnAccount.classList.toggle("logged-in", !!cloudSession);
    }
    if (el.hudQuestCount && el.btnQuests) {
      const dq = ensureDailyQuests();
      const doneCnt = dq.items.filter((q) => q.done).length;
      el.hudQuestCount.textContent = `${doneCnt}/${dq.items.length}`;
      el.btnQuests.classList.toggle("all-done", doneCnt >= dq.items.length);
    }
    el.btnBgm.textContent = "音乐";
    el.btnBgm.classList.toggle("active", save.cfg.bgm);
    el.btnSfx.textContent = "音效";
    el.btnSfx.classList.toggle("active", save.cfg.sfx);
    el.btnVoice.textContent = "朗读";
    el.btnVoice.classList.toggle("active", save.cfg.voice);
    el.btnHints.textContent = "指法";
    el.btnHints.classList.toggle("active", save.cfg.hints);
    el.keyboardBoard.classList.toggle("hints-on", save.cfg.hints);
    applyRowFocus();
  }

  // ==================== 8. 打字卷轴与指法高亮 ====================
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
    const start = Math.max(0, game.tapeIdx - 2);
    const end = Math.min(game.tape.length, game.tapeIdx + 20);
    el.tapeTrack.innerHTML = "";

    for (let i = start; i < end; i++) {
      const item = game.tape[i];
      const span = document.createElement("span");
      span.className = "t-char";
      if (item.ch === " ") span.classList.add("space-char");
      if (i < game.tapeIdx) span.classList.add("done");
      else if (i === game.tapeIdx) span.classList.add("current");
      span.textContent = item.ch === " " ? "␣" : item.ch;
      el.tapeTrack.appendChild(span);
    }

    const cur = game.tape[game.tapeIdx];
    el.playingMeaning.textContent = cur && cur.wordMeaning ? cur.wordMeaning : "";
    highlightKey(cur ? cur.ch : null);
  }

  function highlightKey(ch) {
    Object.values(keyNodes).forEach((n) => n.classList.remove("target", "target-shift"));
    document.querySelectorAll(".h-finger").forEach((f) => f.classList.remove("active-hf"));
    if (!ch) return;
    const info = CHAR_MAP[ch];
    if (!info) return;

    if (keyNodes[info.code]) keyNodes[info.code].classList.add("target");
    document.querySelectorAll(`.h-finger[data-hf="${info.f}"]`).forEach((f) => f.classList.add("active-hf"));

    const fn = FINGER_NAMES[info.f];
    let tip = fn ? `${fn.name} → ${info.disp}` : `按 ${info.disp}`;
    if (info.shift) {
      const shiftCode = fn && fn.hand === "left" ? "ShiftRight" : "ShiftLeft";
      const shiftFinger = shiftCode === "ShiftLeft" ? "lp" : "rp";
      if (keyNodes[shiftCode]) keyNodes[shiftCode].classList.add("target-shift");
      document.querySelectorAll(`.h-finger[data-hf="${shiftFinger}"]`).forEach((f) => f.classList.add("active-hf"));
      tip = `Shift + ${tip}`;
    }
    el.fingerBadge.textContent = tip;
  }

  // ==================== 9. 赛道道具生成、启动、输入与结算 ====================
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
    if (!battle.active && !isCourseUnlocked(courseId)) return;
    initAudio();
    game.course = COURSES.find((c) => c.id === courseId) || COURSES[0];
    game.activeMap = game.mapChoice === "auto" ? game.course.mapId : game.mapChoice;
    game.phase = "playing";
    if (battle.active) {
      battle.rng = mulberry32(battle.seed);
      battle.started = true;
      game.role = "police";
      el.battleHud.classList.remove("hidden");
      el.battleOverlay.classList.add("hidden");
    }
    const isInsane = game.speedKey === "insane";
    game.police = { pos: 60, v: 0, vehicle: isInsane && game.role === "thief" ? 2 : 0, stumble: 0, frozen: 0, slowed: 0, anim: 0 };
    game.thief  = { pos: 380, v: 0, vehicle: isInsane && game.role === "police" ? 2 : 0, stumble: 0, frozen: 0, slowed: 0, anim: 0 };
    game.camX = 0;
    game.shake = 0;
    game.turboTimer = 0;
    game.magnetTimer = 0;
    game.roundCoins = 0;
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

    el.menuOverlay.classList.add("hidden");
    el.resultOverlay.classList.add("hidden");
    el.hudMap.textContent = MAPS[game.activeMap].name;
    el.playingCourse.textContent = `${game.course.id} ${game.course.name}${isInsane ? " · 很快" : ""}`;

    applyRowFocus();
    refillTape(28);
    renderTape();
    updateHud();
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
      location.href = "../../index.html";
      return;
    }
    game.phase = "menu";
    stopBgm();
    el.resultOverlay.classList.add("hidden");
    el.menuOverlay.classList.remove("hidden");
    el.playingCourse.textContent = "准备";
    el.playingMeaning.textContent = "F / J";
    el.tapeTrack.innerHTML = "";
    highlightKey(null);
    applyRowFocus();
    renderCourses();
    syncToolbar();
  }

  function updateHud() {
    const p = getPlayerActor();
    el.hudCoins.textContent = String(save.coins);
    el.hudRank.textContent = getRankName();
    el.hudVehicle.textContent = vehicleLabel(p.vehicle, game.role);
    el.hudCombo.textContent = String(game.combo);
    const total = game.hits + game.misses;
    const acc = total ? Math.round((game.hits / total) * 100) : 100;
    el.hudAcc.textContent = `${acc}%`;
    const mins = Math.max(0.05, (Date.now() - game.startTime) / 60000);
    const cpm = game.phase === "playing" ? Math.round(game.hits / mins) : 0;
    el.hudCpm.textContent = `${cpm} 字/分`;
    if (battle.active && el.battleMeProgress) {
      el.battleMeProgress.textContent = `${Math.round(Math.min(1, game.tapeIdx / BATTLE_LEN) * 100)}%`;
      el.battleFoeProgress.textContent = `${Math.round(battle.foeProgress * 100)}%`;
    }
    el.shopDot.classList.toggle("hidden", !hasAffordableShopItem());
  }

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
    const node = keyNodes[code];
    if (!node) return;
    node.classList.add(cls);
    setTimeout(() => node.classList.remove(cls), 160);
  }

  function earnCoins(amount) {
    if (amount <= 0) return;
    game.roundCoins += amount;
    save.coins += amount;
    save.totalCoinsEarned += amount;
    if (save.totalCoinsEarned >= 100) unlockBadge("rich_100");
    if (save.totalCoinsEarned >= 1000) unlockBadge("rich_1000");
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
      // 金币袋（控制通胀：+5 枚）
      earnCoins(5);
      sfx.coin();
      addPopup(pPt.x, pPt.y - 68, "神秘礼盒：+5 枚小金币!", "#d97706");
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
        unlockBadge("combo_20");
      } else if (game.combo >= 12) {
        p.vehicle = 2;
        unlockBadge("combo_12");
      } else if (game.combo >= 5) {
        p.vehicle = 1;
      }

      if (p.vehicle > prevV) {
        if (p.vehicle === 1) {
          sfx.bikeBell();
          addPopup(pPt.x, pPt.y - 58, game.role === "police" ? "骑上单车加速!" : "踩上滑板飞奔!", "#16a34a");
        } else if (p.vehicle === 2) {
          sfx.siren();
          game.shake = 6;
          addPopup(pPt.x, pPt.y - 64, game.role === "police" ? "警车出动! 呜哇~" : "摩托全速冲刺!", "#2563eb");
        } else if (p.vehicle === 3) {
          sfx.heli();
          game.shake = 8;
          if (!game.heliBonusClaimed) {
            game.heliBonusClaimed = true;
            earnCoins(5);
            addPopup(pPt.x, pPt.y - 72, game.role === "police" ? "20连击! 超级直升机起飞! +5金币" : "20连击! 喷气飞行器起飞! +5金币", "#9333ea");
          } else {
            addPopup(pPt.x, pPt.y - 72, game.role === "police" ? "20连击! 超级直升机起飞!" : "20连击! 喷气飞行器起飞!", "#9333ea");
          }
        }
      } else {
        sfx.hit(game.combo);
      }

      const boost = p.vehicle === 3 ? 122 : p.vehicle === 2 ? 96 : p.vehicle === 1 ? 74 : 56;
      const maxV = game.speedKey === "insane" ? 285 : 210;
      p.v = Math.min(maxV, Math.max(p.v + boost * 0.62, boost));
      p.stumble = 0;

      spawnDustAt(pPt.x, pPt.y, pPt.facing, p.vehicle >= 2 ? 5 : 3);
      flashKey(code, "hit");

      game.tapeIdx++;
      renderTape();
      if (battle.active) {
        reportBattleProgress();
        if (game.tapeIdx >= BATTLE_LEN) {
          finishRound(true, "你先打完了，赢啦！", "胜利！");
          return;
        }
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
      flashKey(code, "miss");
      const curSpan = el.tapeTrack.querySelector(".t-char.current");
      if (curSpan) {
        curSpan.classList.remove("wrong");
        void curSpan.offsetWidth;
        curSpan.classList.add("wrong");
      }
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
    let starChestCoins = 0;
    const newBadges = [];

    if (playerWon) {
      sfx.win();
      save.wins++;
      stars = acc >= 94 && game.maxCombo >= 10 ? 3 : acc >= 82 ? 2 : 1;
      const speedMul = SPEED_COIN_MUL[game.speedKey] || 1.0;
      bonusCoins = Math.max(6, Math.round((8 + stars * 5) * speedMul));
      earnCoins(bonusCoins);

      if (!save.clearedCourses.includes(game.course.id)) {
        save.clearedCourses.push(game.course.id);
      }
      save.courseStars[game.course.id] = Math.max(save.courseStars[game.course.id] || 0, stars);

      // 首次集星宝箱（每关 1/2/3 星各领一次）
      const prevClaimed = save.claimedStarChests[game.course.id] || 0;
      if (stars > prevClaimed) {
        for (let s = prevClaimed + 1; s <= stars; s++) {
          starChestCoins += STAR_CHEST_REWARDS[s] || 0;
        }
        save.claimedStarChests[game.course.id] = stars;
        earnCoins(starChestCoins);
      }

      const b1 = unlockBadge("first_win"); if (b1) newBadges.push(b1.name);
      if (game.misses === 0 && game.hits >= 15) {
        const b2 = unlockBadge("perfect"); if (b2) newBadges.push(b2.name);
      }
      if (save.clearedCourses.length >= COURSES.length) {
        const b3 = unlockBadge("all_clear"); if (b3) newBadges.push(b3.name);
      }
      if (game.speedKey === "insane") {
        const b4 = unlockBadge("insane_win"); if (b4) newBadges.push(b4.name);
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
      // 没追上给 3 枚鼓励金币，保护积极性
      bonusCoins = 3;
      earnCoins(bonusCoins);
    }

    // 检查每日 3 个小任务并自动发放奖励
    const completedQuests = updateDailyQuestsAfterRound({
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
    if (battle.active) reportBattleProgress(true);

    el.resultStamp.textContent = stampText;
    el.resultStamp.classList.toggle("lose", !playerWon);
    el.resStars.innerHTML = renderStarsHtml(stars);
    el.resultTitle.textContent = playerWon
      ? (game.role === "police" ? "太神速了，小警官！" : "漂亮！成功大逃脱！")
      : (game.role === "police" ? "差一点点就抓到了！" : "被警察叔叔追上了！");
    el.resultSub.textContent = reasonText;

    const parts = [];
    if (playerWon) parts.push(`破案奖励 +${bonusCoins}`);
    else parts.push(`鼓励币 +${bonusCoins}`);
    if (starChestCoins > 0) parts.push(`首通星级宝箱 +${starChestCoins}`);
    if (questCoins > 0) parts.push(`每日任务 +${questCoins}`);
    let rewardMsg = `本局共收获 +${game.roundCoins} 金币（${parts.join(" · ")}）`;
    if (newBadges.length) rewardMsg += ` · 新勋章【${newBadges.join("、")}】`;
    el.resRewardLine.textContent = rewardMsg;

    el.resCpm.textContent = `${cpm} 字/分`;
    el.resAcc.textContent = `${acc}%`;
    el.resCombo.textContent = String(game.maxCombo);
    el.resTime.textContent = `${sec} 秒`;

    const hasNext = !battle.active && game.course.id < COURSES.length && isCourseUnlocked(game.course.id + 1);
    el.btnNext.classList.toggle("hidden", !hasNext);
    if (battle.active) el.btnRetry.classList.add("hidden");
    syncToolbar();

    setTimeout(() => {
      if (game.phase === "caught" || game.phase === "escaped") {
        el.resultOverlay.classList.remove("hidden");
      }
    }, 900);
  }

  // ==================== 10. 物理更新与道具碰撞 ====================
  let lastTs = performance.now();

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
        const foePos = 80 + battle.foeProgress * (TRACK_UNITS - 160);
        r.pos += (foePos - r.pos) * Math.min(1, dt * 6);
        r.anim += dt * 8;
        p.pos = 80 + Math.min(1, game.tapeIdx / BATTLE_LEN) * (TRACK_UNITS - 160);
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
          earnCoins(1);
          sfx.coin();
          addPopup(pPt.x, pPt.y - 46, "+1 金币", "#d97706");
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

  // ==================== 11. 世界场景与赛道绘制 ====================
  function strokeTrackCurve(mapId, W, H, steps, tMax = 1) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const p = rawTrackPos(mapId, (i / steps) * tMax, W, H);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
  }

  function drawCurvedRoad(mapId, W, H, roadW, borderColor, roadColor, dashColor, tMax = 1) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const steps = MAPS[mapId].worldMul > 1 ? 260 : 160;
    strokeTrackCurve(mapId, W, H, steps, tMax);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = roadW + 8;
    ctx.stroke();

    strokeTrackCurve(mapId, W, H, steps, tMax);
    ctx.strokeStyle = roadColor;
    ctx.lineWidth = roadW;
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

    ctx.restore();
  }

  // ---------- 6 大主题背景 ----------
  function drawPlaygroundScene(W, H) {
    ctx.fillStyle = "#86efac";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#4ade80";
    for (let x = 24; x < W; x += 95) {
      ctx.beginPath(); ctx.arc(x, 34, 18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#fef08a"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
    for (let x = 80; x < W - 60; x += 140) {
      ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x + 18, 22); ctx.lineTo(x, 32); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    const cx = W * 0.5;
    const cy = 58 + (H - 82) * 0.54;
    const rx = Math.min(W * 0.40, W / 2 - Math.max(68, W * 0.075));
    const ry = (H - 82) * 0.37;

    // 1/3 代表画 1 整圈红白塑胶跑道
    drawCurvedRoad("playground", W, H, 46, "#1f2430", "#dc5648", "rgba(255,255,255,0.85)", 1 / 3);

    ctx.fillStyle = "#22c55e";
    ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(20, rx - 30), Math.max(15, ry - 30), 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx, cy - Math.max(10, ry - 34)); ctx.lineTo(cx, cy + Math.max(10, ry - 34)); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, Math.min(28, ry * 0.28), 0, Math.PI * 2); ctx.stroke();

    const p = getPlayerActor();
    const lap = Math.min(3, Math.floor((p.pos / TRACK_UNITS) * 3) + 1);
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.font = "900 17px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`阳光小学 400米 操场 · 第 ${lap} / 3 圈`, cx, cy + 6);
  }

  function drawBeachScene(W, H, worldW) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#0284c7");
    sky.addColorStop(0.55, "#bae6fd");
    sky.addColorStop(0.56, "#0ea5e9");
    sky.addColorStop(1, "#0369a1");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, worldW, H);

    ctx.fillStyle = "#fef08a";
    ctx.beginPath(); ctx.arc(game.camX + W - 110, 62, 26, 0, Math.PI * 2); ctx.fill();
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
    drawCurvedRoad("beach", W, H, 38, "#1f2430", "#334155", "#fef08a");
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

    drawCurvedRoad("night", W, H, 36, "#38bdf8", "#1e293b", "#facc15");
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

    drawCurvedRoad("desert", W, H, 38, "#1f2430", "#78350f", "#fef08a");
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

    drawCurvedRoad("snow", W, H, 36, "#1f2430", "#64748b", "#e0f2fe", 1 / 3);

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

    drawCurvedRoad("future", W, H, 36, "#38bdf8", "#1e293b", "#4ade80");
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
    ctx.fillStyle = "#facc15"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2;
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
    ctx.fillStyle = "#f97316"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
    roundRect(ctx, -13, -13, 26, 26, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(-3, -13, 6, 26);
    ctx.fillRect(-13, -3, 26, 6);
    ctx.fillStyle = "#1f2430"; ctx.font = "900 15px sans-serif"; ctx.textAlign = "center";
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

  // ==================== 12. 角色、装扮、4 档载具与宠物绘制 ====================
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
      ctx.fillStyle = carCol.body; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 3;
      roundRect(ctx, -54, -34, 108, 26, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = carCol.roof;
      roundRect(ctx, -30, -56, 60, 24, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#7dd3fc"; ctx.fillRect(-22, -52, 44, 17);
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

    ctx.fillStyle = "#2563eb"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
    roundRect(ctx, -13, -46, 26, 30, 8); ctx.fill(); ctx.stroke();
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

    if (actor.vehicle === 3 && !isCaught) {
      // 喷气飞行器形态
      ctx.translate(0, -24 + Math.sin(Date.now() * 0.012) * 5);
      ctx.fillStyle = "#f97316";
      ctx.beginPath(); ctx.moveTo(-18, -14); ctx.lineTo(-34 - Math.random() * 14, -4); ctx.lineTo(-10, -4); ctx.fill();
    } else if (actor.vehicle === 2 && !isCaught) {
      drawWheel(-24, -6, 12, actor.anim);
      drawWheel(24, -6, 12, actor.anim);
      ctx.fillStyle = "#dc2626"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
      roundRect(ctx, -28, -28, 54, 18, 7); ctx.fill(); ctx.stroke();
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

    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#1f2430"; ctx.lineWidth = 2.5;
    roundRect(ctx, -13, -46, 26, 30, 8); ctx.fill();
    ctx.fillStyle = "#1f2430";
    ctx.fillRect(-12, -40, 24, 5);
    ctx.fillRect(-12, -30, 24, 5);
    ctx.stroke();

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
    ctx.fillStyle = "#1f2430"; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#cbd5e1"; ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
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

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    update(dt);
    drawScene();
    requestAnimationFrame(loop);
  }

  // ==================== 13. 装备商店、每日任务、云端账号与勋章档案 ====================
  function renderShop() {
    el.shopCoins.textContent = String(save.coins);
    const items = SHOP_ITEMS.filter((it) => it.cat === game.shopTab);
    el.shopGrid.innerHTML = "";
    items.forEach((it) => {
      const owned = save.unlockedItems.includes(it.id);
      const equipped = save.equipped[it.cat] === it.id;
      const reqMet = isItemReqMet(it);
      const canBuy = !owned && reqMet && save.coins >= it.price;

      const card = document.createElement("div");
      card.className = `shop-item ${equipped ? "equipped" : ""}`;
      let btnCls = "shop-buy-btn";
      let btnTxt = `${it.price} 金币`;
      if (equipped) { btnCls += " using"; btnTxt = "穿戴中"; }
      else if (owned) { btnCls += " equip"; btnTxt = "立即穿戴"; }
      else if (!reqMet) { btnCls += " locked"; btnTxt = "未解锁"; }
      else if (!canBuy) { btnCls += " locked"; btnTxt = `${it.price} 金币`; }

      const reqHtml = !owned && it.req
        ? `<div class="shop-item-req ${reqMet ? "met" : ""}">${reqMet ? "✓ " : "🔒 "}${it.req.label}</div>`
        : "";

      card.innerHTML = `
        <div class="shop-item-info">
          <div class="shop-item-name">${it.name}</div>
          <div class="shop-item-desc">${it.desc}</div>
          ${reqHtml}
        </div>
        <button class="${btnCls}">${btnTxt}</button>
      `;

      const btn = card.querySelector("button");
      btn.addEventListener("click", () => {
        if (equipped) return;
        if (owned) {
          save.equipped[it.cat] = it.id;
          sfx.hit(4);
          writeSave();
          renderShop();
          syncToolbar();
        } else if (canBuy) {
          save.coins -= it.price;
          save.unlockedItems.push(it.id);
          save.equipped[it.cat] = it.id;
          sfx.buy();
          writeSave(true);
          renderShop();
          syncToolbar();
        }
      });
      el.shopGrid.appendChild(card);
    });
  }

  function openShop() {
    renderShop();
    el.shopModal.classList.remove("hidden");
  }

  function renderQuests() {
    const dq = ensureDailyQuests();
    el.questDateLabel.textContent = "今天";
    el.questList.innerHTML = dq.items.map((q) => {
      const pct = Math.min(100, Math.round(((q.prog || 0) / q.target) * 100));
      return `
        <div class="quest-item ${q.done ? "done" : ""}">
          <div class="quest-top">
            <span class="quest-title">${q.done ? "★ " : ""}${q.title}</span>
            <span class="quest-reward">${q.done ? "已领 +" : "+"}${q.reward} 金币</span>
          </div>
          <div class="quest-bar-wrap">
            <div class="quest-bar"><div class="quest-bar-fill" style="width:${pct}%"></div></div>
            <span class="quest-prog-txt">${Math.min(q.prog || 0, q.target)} / ${q.target}</span>
          </div>
        </div>
      `;
    }).join("");
  }

  function openQuests() {
    renderQuests();
    el.questModal.classList.remove("hidden");
  }

  function showAuthMsg(msg, isOk = false) {
    if (!el.authMsg) return;
    el.authMsg.textContent = msg;
    el.authMsg.classList.toggle("ok", isOk);
    el.authMsg.classList.toggle("hidden", !msg);
  }

  function showCloudActionMsg(msg, isOk = false) {
    if (!el.cloudActionMsg) return;
    el.cloudActionMsg.textContent = msg;
    el.cloudActionMsg.classList.toggle("ok", isOk);
    el.cloudActionMsg.classList.toggle("hidden", !msg);
  }

  function renderAccountPanel() {
    const loggedIn = !!cloudSession;
    el.accountLoggedOut.classList.toggle("hidden", loggedIn);
    el.accountLoggedIn.classList.toggle("hidden", !loggedIn);
    if (loggedIn) {
      el.cloudNickname.textContent = cloudSession.nickname;
      el.cloudSyncDetail.textContent = `状态：${cloudSyncStatus}`;
      el.cloudRankTag.textContent = getRankName();
    } else {
      const isReg = game.authMode === "register";
      el.authMergeWrap.classList.toggle("hidden", !isReg);
      el.btnAuthSubmit.textContent = isReg ? "注册" : "登录";
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  async function loadLeaderboard() {
    el.lbList.innerHTML = `<div class="lb-empty">正在读取好友破案榜...</div>`;
    try {
      const data = await fetchLeaderboard(GAME_ID);
      if (!data || !data.ok) {
        el.lbList.innerHTML = `<div class="lb-empty">${escapeHtml(data?.error || "排行榜暂时打不开")}</div>`;
        return;
      }
      if (!data.list || !data.list.length) {
        el.lbList.innerHTML = `<div class="lb-empty">还没有人上榜</div>`;
        return;
      }
      el.lbList.innerHTML = data.list.map((row, idx) => {
        const rank = idx + 1;
        const rankCls = rank === 1 ? "top1" : rank === 2 ? "top2" : rank === 3 ? "top3" : "";
        const isMe = cloudSession && cloudSession.id === row.id;
        return `
          <div class="lb-row ${isMe ? "me" : ""}">
            <div class="lb-rank ${rankCls}">${rank}</div>
            <div>
              <div class="lb-name">${escapeHtml(row.nickname)}${isMe ? "（我）" : ""}</div>
              <div class="lb-sub">${escapeHtml(row.rankName || "见习小警官")}</div>
            </div>
            <div class="lb-stats">
              <span class="star-val">★ ${row.totalStars}</span>
              <span>破案 ${row.wins}</span>
              <span>连击 ${row.bestCombo}</span>
            </div>
          </div>
        `;
      }).join("");
    } catch (_) {
      el.lbList.innerHTML = `<div class="lb-empty">排行榜暂时打不开</div>`;
    }
  }

  function switchAccountTab(tab) {
    game.accountTab = tab;
    el.accountTabs.querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x.dataset.tab === tab));
    el.accountPanelProfile.classList.toggle("hidden", tab !== "profile");
    el.accountPanelLeaderboard.classList.toggle("hidden", tab !== "leaderboard");
    if (tab === "leaderboard") loadLeaderboard();
    else renderAccountPanel();
  }

  let authChallengeId = "";

  async function loadAuthCaptcha() {
    authChallengeId = "";
    if (el.authCaptchaQuestion) el.authCaptchaQuestion.textContent = "正在出题...";
    if (el.authCaptcha) el.authCaptcha.value = "";
    try {
      const data = await fetchAuthChallenge();
      authChallengeId = data.challengeId;
      if (el.authCaptchaQuestion) el.authCaptchaQuestion.textContent = data.question;
    } catch (err) {
      if (el.authCaptchaQuestion) el.authCaptchaQuestion.textContent = "出题失败，点换一题";
      showAuthMsg(err?.message || "验证题加载失败");
    }
  }

  function openAccount(tab = "profile") {
    showAuthMsg("");
    showCloudActionMsg("");
    switchAccountTab(tab);
    el.accountModal.classList.remove("hidden");
    if (!cloudSession) loadAuthCaptcha();
  }

  async function submitAuth() {
    const nickname = (el.authNickname.value || "").trim();
    const pin = (el.authPin.value || "").trim();
    const captcha = (el.authCaptcha && el.authCaptcha.value || "").trim();
    if (!nickname) { showAuthMsg("请先起一个可爱的小警官昵称哦！"); return; }
    if (!/^\d{4}$/.test(pin)) { showAuthMsg("小密码必须是 4 位数字（例如 1234）"); return; }
    if (!/^\d{1,2}$/.test(captcha)) { showAuthMsg("先算出验证题的答案"); return; }

    el.btnAuthSubmit.disabled = true;
    showAuthMsg("正在连接云端...", true);
    try {
      const res = await authPlayer({
        action: game.authMode,
        nickname,
        pin,
        challengeId: authChallengeId,
        captcha,
        gameId: GAME_ID,
        initialSave: game.authMode === "register" ? (el.authMergeLocal.checked ? save : defaultSave()) : null
      });
      cloudSession = res.session;
      save = normalizeSave(res.save || {});
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
      cloudSyncStatus = "已登录";
      el.authPin.value = "";
      if (el.authCaptcha) el.authCaptcha.value = "";
      renderCourses();
      syncToolbar();
      updateSaveStatusText();
      renderAccountPanel();
      showCloudActionMsg(
        game.authMode === "register"
          ? `注册好了，欢迎你，${res.session.nickname}！`
          : `欢迎回来，${res.session.nickname}！`,
        true
      );
      sfx.buy();
      if (battle.active) initBattle();
    } catch (err) {
      showAuthMsg(err?.message || "登录失败，请稍后再试");
      if (err.refreshChallenge !== false) loadAuthCaptcha();
    } finally {
      el.btnAuthSubmit.disabled = false;
    }
  }

  function logoutCloud() {
    if (!confirm("确定退出吗？")) return;
    saveCloudSession(null);
    cloudSyncStatus = "未登录";
    save = defaultSave();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
    renderCourses();
    syncToolbar();
    updateSaveStatusText();
    renderAccountPanel();
    showAuthMsg("已退出登录，可以输入其他小伙伴的昵称和密码登录啦。", true);
    loadAuthCaptcha();
  }

  function updateSaveStatusText() {
    if (!el.saveStatus) return;
    if (cloudSession) {
      el.saveStatus.textContent = cloudSession.nickname;
      el.saveStatus.classList.add("file-sync");
    } else {
      el.saveStatus.textContent = "本地存档";
      el.saveStatus.classList.remove("file-sync");
    }
    if (cloudSession && el.cloudSyncDetail) {
      el.cloudSyncDetail.textContent = `状态：${cloudSyncStatus}`;
    }
  }

  function exportSaveFile() {
    const blob = new Blob([JSON.stringify(save, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "键盘大追捕存档.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function importSaveFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        if (!parsed || typeof parsed !== "object" || !("coins" in parsed || "wins" in parsed || "totalKeys" in parsed)) {
          alert("这个文件不是有效的游戏存档 (.json) 哦！");
          return;
        }
        save = normalizeSave(parsed);
        writeSave(true);
        renderCourses();
        syncToolbar();
        openRecord();
        alert("存档导入成功！金币、星级、勋章和装备已恢复。");
      } catch (_) {
        alert("读取存档失败，请确认选择的是正确的 .json 存档文件。");
      }
    };
    reader.readAsText(file);
  }

  function openRecord() {
    el.recRank.textContent = getRankName();
    el.recWins.textContent = String(save.wins);
    el.recCombo.textContent = String(save.bestCombo);

    el.recBadges.innerHTML = BADGES.map((b) => {
      const ok = save.badges.includes(b.id);
      return `<div class="badge-chip ${ok ? "unlocked" : ""}" title="${b.desc}">${ok ? "★ " : ""}${b.name}</div>`;
    }).join("");

    const list = Object.entries(save.mistakes).sort((a, b) => b[1] - a[1]).slice(0, 8);
    el.recWeak.innerHTML = list.length
      ? list.map(([k, n]) => `<span class="weak-tag">${k === " " ? "空格" : k} ×${n}</span>`).join("")
      : "还没有按错记录，很稳！";
    updateSaveStatusText();
    el.recordModal.classList.remove("hidden");
  }

  // ==================== 14. 事件绑定 ====================
  window.addEventListener("keydown", (e) => {
    if (typeof e.getModifierState === "function") {
      el.capsWarn.classList.toggle("hidden", !e.getModifierState("CapsLock"));
    }
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (game.phase !== "playing") return;
    if (
      !el.recordModal.classList.contains("hidden") ||
      !el.shopModal.classList.contains("hidden") ||
      !el.questModal.classList.contains("hidden") ||
      !el.accountModal.classList.contains("hidden")
    ) return;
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
  });

  document.querySelectorAll("#role-picker .seg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#role-picker .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      game.role = b.dataset.role;
    });
  });

  document.querySelectorAll("#speed-picker .seg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#speed-picker .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      game.speedKey = b.dataset.speed;
    });
  });

  document.querySelectorAll("#map-picker .seg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#map-picker .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      game.mapChoice = b.dataset.map;
      if (game.mapChoice !== "auto") {
        game.activeMap = game.mapChoice;
        el.hudMap.textContent = MAPS[game.activeMap].name;
      }
    });
  });

  el.shopTabs.querySelectorAll(".seg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      el.shopTabs.querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      game.shopTab = b.dataset.tab;
      renderShop();
    });
  });

  el.accountTabs.querySelectorAll(".seg-btn").forEach((b) => {
    b.addEventListener("click", () => switchAccountTab(b.dataset.tab));
  });

  el.authModeTabs.querySelectorAll(".seg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      el.authModeTabs.querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      game.authMode = b.dataset.mode;
      showAuthMsg("");
      renderAccountPanel();
    });
  });

  el.btnAccount.addEventListener("click", () => openAccount("profile"));
  el.btnCloseAccount.addEventListener("click", () => el.accountModal.classList.add("hidden"));
  el.btnAuthSubmit.addEventListener("click", submitAuth);
  if (el.btnRefreshAuthCaptcha) el.btnRefreshAuthCaptcha.addEventListener("click", loadAuthCaptcha);
  el.authPin.addEventListener("keydown", (e) => { if (e.key === "Enter") submitAuth(); });
  if (el.authCaptcha) el.authCaptcha.addEventListener("keydown", (e) => { if (e.key === "Enter") submitAuth(); });
  el.btnCloudSyncNow.addEventListener("click", () => syncWithCloudNow(true));
  el.btnCloudLogout.addEventListener("click", logoutCloud);
  el.btnRefreshLb.addEventListener("click", loadLeaderboard);

  el.btnQuests.addEventListener("click", openQuests);
  el.btnCloseQuest.addEventListener("click", () => el.questModal.classList.add("hidden"));
  el.btnQuestOk.addEventListener("click", () => el.questModal.classList.add("hidden"));

  el.btnShop.addEventListener("click", openShop);
  el.btnCoinShop.addEventListener("click", openShop);
  el.btnResShop.addEventListener("click", openShop);
  el.btnCloseShop.addEventListener("click", () => el.shopModal.classList.add("hidden"));
  el.btnShopOk.addEventListener("click", () => el.shopModal.classList.add("hidden"));

  el.btnBgm.addEventListener("click", () => {
    save.cfg.bgm = !save.cfg.bgm;
    writeSave(); syncToolbar();
    if (save.cfg.bgm && game.phase === "playing") startBgm();
    else stopBgm();
  });
  el.btnSfx.addEventListener("click", () => { save.cfg.sfx = !save.cfg.sfx; writeSave(); syncToolbar(); });
  el.btnVoice.addEventListener("click", () => { save.cfg.voice = !save.cfg.voice; writeSave(); syncToolbar(); });
  el.btnHints.addEventListener("click", () => { save.cfg.hints = !save.cfg.hints; writeSave(); syncToolbar(); });

  el.btnHome.addEventListener("click", backToMenu);
  el.btnQuit.addEventListener("click", backToMenu);
  el.btnBackMenu.addEventListener("click", backToMenu);
  el.btnRetry.addEventListener("click", () => startGame(game.course.id));
  el.btnNext.addEventListener("click", () => {
    const nextId = Math.min(COURSES.length, game.course.id + 1);
    if (isCourseUnlocked(nextId)) startGame(nextId);
  });

  el.btnRecord.addEventListener("click", openRecord);
  el.btnCloseRecord.addEventListener("click", () => el.recordModal.classList.add("hidden"));
  el.btnRecordOk.addEventListener("click", () => el.recordModal.classList.add("hidden"));
  el.btnExportSave.addEventListener("click", exportSaveFile);
  el.btnImportSave.addEventListener("click", () => el.importSaveInput.click());
  el.importSaveInput.addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    importSaveFile(f);
    e.target.value = "";
  });
  el.btnClearRecord.addEventListener("click", () => {
    if (confirm("确定清空所有破案战绩、金币和装备吗？")) {
      save = defaultSave();
      writeSave(true); renderCourses(); syncToolbar(); openRecord();
    }
  });

  window.addEventListener("beforeunload", () => {
    if (cloudSession) {
      try {
        pushCloudSave(cloudSession, GAME_ID, save, getCloudSummary(), true).catch(() => {});
      } catch (_) {}
    }
  });

  function renderBattleRoom(data) {
    el.battleCode.textContent = data.code;
    el.battleRacers.innerHTML = (data.racers || []).map((r) => (
      `<div class="battle-racer">${escapeHtml(r.nickname)}${r.id === data.meId ? "（我）" : ""}</div>`
    )).join("");
    const isHost = data.hostId === data.meId;
    const ready = !!data.guestId;
    el.btnBattleStart.classList.toggle("hidden", !(isHost && ready && data.status === "waiting"));
    if (data.status === "waiting") {
      el.battleStatus.textContent = ready ? "好友到了，可以开始" : "把房间号告诉好友";
    } else if (data.status === "racing") {
      const wait = Math.max(0, Math.ceil(((data.startAt || 0) - Date.now()) / 1000));
      el.battleStatus.textContent = wait > 0 ? `${wait}` : "开始！";
    }
    const foe = (data.racers || []).find((r) => r.id !== data.meId);
    if (foe) {
      battle.foeProgress = Math.min(1, (foe.tapeIdx || 0) / BATTLE_LEN);
      if (el.battleFoeName) el.battleFoeName.textContent = foe.nickname;
    }
    if (data.status === "racing" && Date.now() >= (data.startAt || 0) && !battle.started && game.phase !== "playing") {
      startGame(data.courseId || 1);
    }
    if (data.status === "finished" && data.winnerId && data.winnerId !== data.meId && game.phase === "playing") {
      finishRound(false, "好友先打完了，再来一局吧！", "差一点！");
    }
  }

  async function reportBattleProgress() {
    if (!battle.active || !cloudSession) return;
    try {
      const data = await battleRequest(cloudSession, {
        action: "progress",
        code: battle.code,
        tapeIdx: game.tapeIdx,
        hits: game.hits,
        misses: game.misses
      });
      renderBattleRoom(data);
    } catch (_) {}
  }

  async function pollBattle() {
    if (!battle.active || !cloudSession) return;
    try {
      const data = await fetchBattle(cloudSession, battle.code);
      battle.seed = data.seed || 1;
      renderBattleRoom(data);
    } catch (err) {
      el.battleStatus.textContent = err.message || "房间连接失败";
    }
  }

  async function initBattle() {
    if (!battle.active) return;
    el.menuOverlay.classList.add("hidden");
    el.battleOverlay.classList.remove("hidden");
    if (!cloudSession) {
      el.battleStatus.textContent = "对战前先登录";
      openAccount("profile");
      return;
    }
    el.battleCode.textContent = battle.code;
    await pollBattle();
    battle.pollTimer = setInterval(pollBattle, 500);
  }

  if (el.btnBattleStart) {
    el.btnBattleStart.addEventListener("click", async () => {
      try {
        const data = await battleRequest(cloudSession, { action: "start", code: battle.code });
        renderBattleRoom(data);
      } catch (err) {
        el.battleStatus.textContent = err.message || "开始失败";
      }
    });
  }

  buildKeyboard();
  renderCourses();
  syncToolbar();
  updateSaveStatusText();
  if (cloudSession) syncWithCloudNow(false);
  el.hudMap.textContent = MAPS[game.activeMap].name;
  syncCanvasSize();
  requestAnimationFrame(loop);
  registerArcadePWA("/sw.js");
  initBattle();
})();
