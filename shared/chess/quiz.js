import SEED from "./quiz-seed.json";

const QUIZ_KEY = "kidarcade_chess_quiz_v1";
const BANK_KEY = "kidarcade_chess_quiz_bank_v1";
const GUEST_ID = "guest";
const MAX_TRACKED_IDS = 1200;
export const MASTERY = 3;

let bank = normalizeBank(SEED);

function normalizePlayerId(playerId) {
  const clean = String(playerId || "").trim().toLowerCase();
  return clean || GUEST_ID;
}

function normalizeBank(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((it) => it && it.id && it.stem && Array.isArray(it.choices) && it.choices.length === 4)
    .map((it) => ({
      id: String(it.id),
      subject: String(it.subject || "常识"),
      stem: String(it.stem),
      choices: it.choices.map((c) => String(c)),
      answer: Math.max(0, Math.min(3, Number(it.answer) || 0)),
      fixed: it.fixed !== false
    }));
}

export function setQuizBank(list) {
  const next = normalizeBank(list);
  if (next.length) bank = next;
  return bank.length;
}

export async function loadQuizBank() {
  let cachedVersion = 0;
  try {
    const cached = JSON.parse(localStorage.getItem(BANK_KEY) || "null");
    if (cached?.questions?.length) {
      setQuizBank(cached.questions);
      cachedVersion = Number(cached.version) || 0;
    }
  } catch {}

  try {
    const qs = cachedVersion > 0 ? `?v=${encodeURIComponent(cachedVersion)}` : "";
    const res = await fetch(`/api/quiz${qs}`, { cache: "no-store" });
    const data = await res.json();
    if (data?.ok && !data.unchanged && Array.isArray(data.questions) && data.questions.length) {
      setQuizBank(data.questions);
      localStorage.setItem(BANK_KEY, JSON.stringify({
        version: data.version || 0,
        questions: data.questions
      }));
    }
  } catch {}
  return bank.length;
}

function today() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function loadStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(QUIZ_KEY) || "{}") || {};
    if (raw.profiles && typeof raw.profiles === "object") return raw;
    // 平滑迁移旧版单用户结构到 guest 档案
    if (raw.pass || raw.day) {
      return {
        profiles: {
          [GUEST_ID]: {
            pass: raw.pass && typeof raw.pass === "object" ? raw.pass : {},
            day: raw.day && typeof raw.day === "object" ? raw.day : {}
          }
        }
      };
    }
  } catch {}
  return { profiles: {} };
}

function saveStore(store) {
  try {
    localStorage.setItem(QUIZ_KEY, JSON.stringify(store));
  } catch {}
}

function pruneProfile(profile, todayStr) {
  const pass = {};
  const passEntries = Object.entries(profile.pass || {})
    .filter(([k, v]) => k && Number(v) > 0)
    .slice(-MAX_TRACKED_IDS);
  for (const [k, v] of passEntries) {
    pass[k] = Math.min(MASTERY, Math.max(0, Math.floor(Number(v) || 0)));
  }

  const day = {};
  for (const [k, d] of Object.entries(profile.day || {})) {
    if (d === todayStr) day[k] = todayStr;
  }
  return { pass, day };
}

function getProfile(store, playerId, todayStr = today()) {
  const pid = normalizePlayerId(playerId);
  store.profiles = store.profiles || {};
  const cleaned = pruneProfile(store.profiles[pid] || {}, todayStr);
  store.profiles[pid] = cleaned;
  return cleaned;
}

export function exportQuizMastery(playerId) {
  const store = loadStore();
  const profile = getProfile(store, playerId);
  return profile.pass;
}

export function mergeQuizMastery(playerId, remotePass) {
  if (!remotePass || typeof remotePass !== "object") return;
  const pid = normalizePlayerId(playerId);
  const store = loadStore();
  const profile = getProfile(store, pid);
  for (const [id, val] of Object.entries(remotePass)) {
    const n = Math.min(MASTERY, Math.max(0, Math.floor(Number(val) || 0)));
    if (n > (profile.pass[id] || 0)) profile.pass[id] = n;
  }
  store.profiles[pid] = pruneProfile(profile, today());
  saveStore(store);
}

function quizzesAtRest(playerId) {
  const t = today();
  const store = loadStore();
  const profile = getProfile(store, playerId, t);
  const rest = new Set();
  for (const it of bank) {
    if ((profile.pass[it.id] || 0) >= MASTERY || profile.day[it.id] === t) {
      rest.add(it.id);
    }
  }
  return rest;
}

function present(src, rnd) {
  const choices = src.choices.slice();
  let answer = src.answer;
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
    if (answer === i) answer = j;
    else if (answer === j) answer = i;
  }
  return { ...src, choices, answer };
}

function numQ(stem, answer, w1, w2, w3) {
  const opts = [];
  const add = (v) => {
    const s = String(v);
    if (!opts.includes(s)) opts.push(s);
  };
  add(answer);
  for (const w of [w1, w2, w3, answer + 10, answer - 1, answer + 2]) {
    if (w >= 0 && w !== answer) add(w);
    if (opts.length === 4) break;
  }
  if (opts.length < 4) return null;
  return { id: "mg:" + stem, subject: "数学", stem, choices: opts, answer: 0, fixed: false };
}

function textQ(stem, ans, b, c, d) {
  const opts = [];
  for (const x of [ans, b, c, d]) if (!opts.includes(x)) opts.push(x);
  if (opts.length < 4) return null;
  return { id: "mg:" + stem, subject: "数学", stem, choices: opts, answer: 0, fixed: false };
}

function rawMath(rnd, kind) {
  const n = (a, b) => a + Math.floor(rnd() * b);
  switch (kind) {
    case 0: {
      const a = 180 + n(0, 700), b = 160 + n(0, 700), s = a + b;
      return numQ(`${a} + ${b} = ？`, s, s + 10, s - 10, s + 100);
    }
    case 1: {
      const a = 500 + n(0, 800);
      const b = 80 + n(0, Math.min(350, a - 40));
      const s = a - b;
      return numQ(`${a} − ${b} = ？`, s, s + 10, s + 100, Math.max(0, s - 10));
    }
    case 2: {
      const a = 12 + n(0, 70), b = 3 + n(0, 7), s = a * b;
      return numQ(`${a} × ${b} = ？`, s, s + a, s - a, a + b);
    }
    case 3: {
      const b = 3 + n(0, 7), q = 12 + n(0, 40), a = b * q;
      return numQ(`${a} ÷ ${b} = ？`, q, q + 1, Math.max(0, q - 1), q + b);
    }
    case 4: {
      const b = 3 + n(0, 7), qn = 8 + n(0, 12), r = 1 + n(0, b - 1), a = b * qn + r;
      return textQ(`${a} ÷ ${b} 的商和余数是？`, `${qn} 余 ${r}`, `${qn - 1} 余 ${r}`, `${qn} 余 ${r === 1 ? 2 : r - 1}`, `${qn + 1} 余 ${r}`);
    }
    case 5: {
      const l = 6 + n(0, 18), w = 3 + n(0, l - 2), area = rnd() < 0.5;
      const ans = area ? l * w : 2 * (l + w);
      const stem = `长方形长 ${l} 厘米、宽 ${w} 厘米，${area ? "面积是多少平方厘米？" : "周长是多少厘米？"}`;
      return numQ(stem, ans, area ? 2 * (l + w) : l * w, l + w, ans + l);
    }
    case 6: {
      const start = 7 + n(0, 8), hours = 2 + n(0, 5);
      return numQ(`从 ${start} 时到 ${start + hours} 时，经过了几小时？`, hours, hours + 1, hours - 1, start);
    }
    default: {
      const v = 2 + n(0, 8), kindUnit = n(0, 3);
      if (kindUnit === 0) return numQ(`${v} 千米 = 多少米？`, v * 1000, v * 100, v * 10, v * 10000);
      if (kindUnit === 1) return numQ(`${v} 千克 = 多少克？`, v * 1000, v * 100, v * 10, v * 10000);
      return numQ(`${v} 米 = 多少厘米？`, v * 100, v * 10, v * 1000, v);
    }
  }
}

function generateMath(rnd) {
  for (let i = 0; i < 12; i++) {
    const it = rawMath(rnd, Math.floor(rnd() * 8));
    if (it) return it;
  }
  return rawMath(rnd, 0);
}

export function drawQuiz(avoidId, playerId = GUEST_ID, rnd = Math.random) {
  const rest = quizzesAtRest(playerId);
  const pool = bank.filter((it) => !rest.has(it.id) && it.id !== avoidId);

  if (!pool.length || Math.floor(rnd() * 4) === 0) {
    const gen = generateMath(rnd);
    if (gen && gen.id !== avoidId) return present(gen, rnd);
  }
  if (!pool.length) {
    const fallbackPool = bank.filter((it) => it.id !== avoidId);
    const pick = fallbackPool.length
      ? fallbackPool[Math.floor(rnd() * fallbackPool.length)]
      : bank[Math.floor(rnd() * bank.length)];
    return present(generateMath(rnd) || pick, rnd);
  }

  const subjects = ["语文", "语文", "英语", "科学", "科学", "常识", "数学"];
  const want = subjects[Math.floor(rnd() * subjects.length)];
  const sub = pool.filter((it) => it.subject === want);
  const candidates = sub.length ? sub : pool;
  return present(candidates[Math.floor(rnd() * candidates.length)], rnd);
}

export function creditQuiz(id, playerId = GUEST_ID) {
  if (!id) return { passes: 0, added: false, masteredNow: false };
  const t = today();
  const store = loadStore();
  const profile = getProfile(store, playerId, t);
  let n = profile.pass[id] || 0;
  if (n >= MASTERY || profile.day[id] === t) {
    return { passes: n, added: false, masteredNow: n >= MASTERY };
  }
  n += 1;
  profile.pass[id] = n;
  profile.day[id] = t;
  saveStore(store);
  return { passes: n, added: true, masteredNow: n >= MASTERY };
}

export function penalizeQuiz(id, playerId = GUEST_ID) {
  if (!id) return;
  const t = today();
  const store = loadStore();
  const profile = getProfile(store, playerId, t);
  const prev = profile.pass[id] || 0;
  if (prev > 0 && prev < MASTERY) {
    profile.pass[id] = prev - 1;
    if (profile.pass[id] === 0) delete profile.pass[id];
    saveStore(store);
  }
}
