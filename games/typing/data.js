export const GAME_ID = "typing";
export const SAVE_KEY = "kidarcade_typing_v1";
export const TRACK_UNITS = 2800;
export const BATTLE_LEN = 40;

export const MAPS = {
  playground: { id: "playground", name: "操场", charScale: 0.78, worldMul: 1.0, laps: 3 },
  beach:      { id: "beach",      name: "海滨", charScale: 0.86, worldMul: 2.6, laps: 1 },
  night:      { id: "night",      name: "夜路", charScale: 0.80, worldMul: 2.5, laps: 1 },
  desert:     { id: "desert",     name: "峡谷", charScale: 0.85, worldMul: 2.6, laps: 1 },
  snow:       { id: "snow",       name: "冰雪", charScale: 0.74, worldMul: 1.0, laps: 3 },
  future:     { id: "future",     name: "高架", charScale: 0.84, worldMul: 2.6, laps: 1 }
};

export const RANKS = [
  { minWins: 0,  name: "见习小警官" },
  { minWins: 2,  name: "巡逻警员" },
  { minWins: 5,  name: "飞车警探" },
  { minWins: 10, name: "王牌警长" },
  { minWins: 20, name: "键盘大英雄" }
];

export const SPEED_COIN_MUL = {
  easy: 0.6,
  normal: 1.0,
  fast: 1.4,
  insane: 2.0
};

export const STAR_CHEST_REWARDS = { 1: 8, 2: 12, 3: 20 };

export const SHOP_ITEMS = [
  // 头饰
  { id: "hat_cap",    cat: "hat", name: "经典警帽",     desc: "威风凛凛的小警官标配",     price: 0 },
  { id: "hat_cowboy", cat: "hat", name: "西部牛仔帽",   desc: "大檐棕帽，追捕自带西部范", price: 100 },
  { id: "hat_astro",  cat: "hat", name: "宇航员头盔",   desc: "酷炫太空面罩，像未来战士", price: 280 },
  { id: "hat_dino",   cat: "hat", name: "霸王龙连帽",   desc: "戴上绿色恐龙头套吓跑小偷", price: 460, req: { type: "wins", val: 5, label: "需累计破案 5 次" } },
  { id: "hat_crown",  cat: "hat", name: "黄金小皇冠",   desc: "闪闪发光的打字小冠军",     price: 720, req: { type: "stars", val: 12, label: "需累计集齐 12 颗星" } },
  // 座驾涂装
  { id: "car_classic", cat: "car", name: "经典蓝白涂装", desc: "最经典的巡逻警车配色",     price: 0 },
  { id: "car_flame",   cat: "car", name: "烈焰超跑涂装", desc: "火红车身 + 闪电拉花",      price: 160 },
  { id: "car_dino",    cat: "car", name: "恐龙装甲涂装", desc: "丛林绿迷彩 + 恐龙背刺",    price: 400, req: { type: "combo", val: 12, label: "需达成过 12 连击" } },
  { id: "car_gold",    cat: "car", name: "黄金战车涂装", desc: "土豪金炫酷座驾，全场最亮", price: 950, req: { type: "stars", val: 15, label: "需累计集齐 15 颗星" } },
  // 跟随宠物
  { id: "pet_none",  cat: "pet", name: "独自出动",     desc: "不带宠物伙伴",                 price: 0 },
  { id: "pet_shiba", cat: "pet", name: "警犬小柴",     desc: "戴红领巾的柴犬紧跟你奔跑！",   price: 140 },
  { id: "pet_dino",  cat: "pet", name: "迷你小恐龙",   desc: "绿油油的小霸王龙蹦蹦跳跳跟着", price: 340, req: { type: "courses", val: 3, label: "需通关 3 个不同关卡" } },
  { id: "pet_robot", cat: "pet", name: "悬浮小机器人", desc: "编程小助手，喷蓝光陪你飞驰！", price: 800, req: { type: "course_id", val: 5, label: "通关单词关" } }
];

export const BADGES = [
  { id: "first_win",  name: "首战告捷",   desc: "成功通关 1 次" },
  { id: "combo_12",   name: "飞车警探",   desc: "达成 12 连击开警车" },
  { id: "combo_20",   name: "王牌飞行员", desc: "达成 20 连击开直升机" },
  { id: "perfect",    name: "神枪手",     desc: "零失误赢得一局" },
  { id: "rich_100",   name: "存钱小能手", desc: "累计赚到 100 金币" },
  { id: "rich_1000",  name: "金币大亨",   desc: "累计赚到 1000 金币" },
  { id: "all_clear",  name: "全关大满贯", desc: "全部关卡通关" },
  { id: "insane_win", name: "光速手速王", desc: "在变态快模式下赢得一局" }
];

export const SYMBOL_TIPS = {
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

export const CODE_WORDS = [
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

export const HOME_KEYS = ["a", "s", "d", "f", "g", "h", "j", "k", "l", ";"];
export const TOP_KEYS = ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"];
export const BOTTOM_KEYS = ["z", "x", "c", "v", "b", "n", "m"];
export const HOME_CODES = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon"];
export const TOP_CODES = ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP"];
export const BOTTOM_CODES = ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM"];
export const SHORT_WORDS = CODE_WORDS.filter((item) => item.w.length <= 4);
export const SENTENCES = [
  { s: "i can run", m: "我会跑" },
  { s: "the cat is fat", m: "这只猫很胖" },
  { s: "we like to play", m: "我们喜欢玩" },
  { s: "look at the dog", m: "看那只狗" },
  { s: "go to the park", m: "去公园" },
  { s: "i see a red car", m: "我看见一辆红车" },
  { s: "the sun is hot", m: "太阳很热" },
  { s: "open the door", m: "开门" }
];

export const COURSES = [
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

// ==================== 实体键盘布局与物理键位映射 ====================
export const FINGER_NAMES = {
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

export const KB_ROWS = [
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

export const DAILY_QUEST_POOLS = {
  practice: [
    { id: "keys_80",  title: "打对 80 个键",  target: 80,  reward: 12 },
    { id: "keys_120", title: "打对 120 个键", target: 120, reward: 18 }
  ],
  skill: [
    { id: "combo_12",  title: "达成 12 连击",      target: 1, reward: 15 },
    { id: "acc_92",    title: "正确率 92% 赢一局",    target: 1, reward: 18 },
    { id: "perfect_1", title: "零失误赢一局",         target: 1, reward: 22 }
  ],
  challenge: [
    { id: "wins_2",       title: "赢 2 局",                   target: 2, reward: 18 },
    { id: "hard_course",  title: "玩数字或符号关",   target: 1, reward: 20 },
    { id: "speed_normal", title: "普通或更快赢一局",         target: 1, reward: 22 }
  ]
};

export const RIVAL_SPEEDS = {
  easy: 23,
  normal: 39,
  fast: 58,
  insane: 118
};

export function buildCharMaps() {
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
  return { CHAR_MAP, CODE_MAP };
}
