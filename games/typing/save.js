import {
  BADGES,
  COURSES,
  DAILY_QUEST_POOLS,
  RANKS,
  SAVE_KEY,
  SHOP_ITEMS
} from "./data.js";

export function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function buildDailyQuestsForDate(dateStr) {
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

export function defaultSave() {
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

export function normalizeSave(parsed) {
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

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return normalizeSave(JSON.parse(raw));
  } catch (_) {}
  return defaultSave();
}

export function persistSave(save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
}

export function getTodayQuests(save) {
  const today = getTodayStr();
  if (!save.dailyQuests || save.dailyQuests.date !== today || !Array.isArray(save.dailyQuests.items)) {
    save.dailyQuests = buildDailyQuestsForDate(today);
  }
  return save.dailyQuests;
}

export function updateDailyQuestsAfterRound(save, { hits, misses, acc, maxCombo, playerWon, courseId, speedKey }) {
  const dq = getTodayQuests(save);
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

export function getTotalStars(save) {
  return Object.values(save.courseStars || {}).reduce((sum, v) => sum + (Number(v) || 0), 0);
}

export function isItemReqMet(save, it) {
  if (!it.req) return true;
  const r = it.req;
  if (r.type === "wins") return save.wins >= r.val;
  if (r.type === "stars") return getTotalStars(save) >= r.val;
  if (r.type === "combo") return save.bestCombo >= r.val;
  if (r.type === "courses") return save.clearedCourses.length >= r.val;
  if (r.type === "course_id") return save.clearedCourses.includes(r.val);
  return true;
}

export function getRankName(save) {
  let name = RANKS[0].name;
  for (const r of RANKS) {
    if (save.wins >= r.minWins) name = r.name;
  }
  return name;
}

export function hasAffordableShopItem(save) {
  return SHOP_ITEMS.some((it) => !save.unlockedItems.includes(it.id) && isItemReqMet(save, it) && save.coins >= it.price);
}

export function isCourseUnlocked(save, courseId) {
  if (courseId <= 1) return true;
  return save.clearedCourses.includes(courseId - 1) || (save.courseStars[courseId - 1] || 0) > 0;
}

export function getCloudSummary(save) {
  return {
    stars: getTotalStars(save),
    wins: save.wins || 0,
    bestScore: save.bestCombo || 0,
    rankName: getRankName(save)
  };
}

export function calcSaveScore(s) {
  return (s.totalKeys || 0) + (s.wins || 0) * 100 + (s.totalCoinsEarned || 0) + (s.unlockedItems?.length || 0) * 50;
}

export function unlockBadge(save, id) {
  if (!save.badges.includes(id)) {
    save.badges.push(id);
    return BADGES.find((b) => b.id === id) || null;
  }
  return null;
}

export function courseById(id) {
  return COURSES.find((c) => c.id === id) || COURSES[0];
}
