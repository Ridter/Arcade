import T2S from "./t2s.json";
import { mulberry32 } from "../prng.js";

const POETRY_PATHS = [
  ["qj", "%E8%92%99%E5%AD%A6/qianjiashi.json"],
  ["ts", "%E8%92%99%E5%AD%A6/tangshisanbaishou.json"]
];
const SANZIJING_PATH = "%E8%92%99%E5%AD%A6/sanzijing-new.json";

const CDN_BASES = [
  "https://cdn.jsdelivr.net/gh/chinese-poetry/chinese-poetry@master/",
  "https://fastly.jsdelivr.net/gh/chinese-poetry/chinese-poetry@master/",
  "https://raw.githubusercontent.com/chinese-poetry/chinese-poetry/master/"
];

const BLOCKED = /战|殺|杀|血|屍|尸|鬼|妾|妓|酒色|胡虏|胡虜|可汗/;
const SLOT_MS = 12 * 60 * 60 * 1000;

const EN_WORDS = [
  ["apple", "苹果"], ["banana", "香蕉"], ["orange", "橙子"], ["water", "水"],
  ["milk", "牛奶"], ["bread", "面包"], ["school", "学校"], ["teacher", "老师"],
  ["student", "学生"], ["friend", "朋友"], ["family", "家庭"], ["mother", "妈妈"],
  ["father", "爸爸"], ["happy", "高兴"], ["morning", "早上"], ["night", "夜晚"],
  ["window", "窗户"], ["pencil", "铅笔"], ["book", "书本"], ["ruler", "尺子"],
  ["rabbit", "兔子"], ["tiger", "老虎"], ["monkey", "猴子"], ["panda", "熊猫"],
  ["yellow", "黄色"], ["green", "绿色"], ["cloud", "云朵"], ["rain", "下雨"],
  ["winter", "冬天"], ["summer", "夏天"], ["music", "音乐"], ["garden", "花园"]
];

const EXTRA_FACTS = [
  ["sci", "太阳每天从哪个方向升起？", "东方", ["西方", "南方", "北方"]],
  ["sci", "一年通常有几个季节？", "4 个", ["2 个", "3 个", "6 个"]],
  ["sci", "绿色植物生长通常离不开？", "阳光、空气和水", ["只要石头", "只要塑料", "只要玻璃"]],
  ["sci", "水在标准大气压下结冰的温度是？", "0℃", ["10℃", "50℃", "100℃"]],
  ["sci", "彩虹通常出现在什么时候？", "雨后天晴时", ["半夜黑天时", "暴风雪中", "大雾弥漫的深夜"]],
  ["sci", "蝙蝠在夜间飞行主要靠什么探路？", "超声波回声", ["手电筒", "敏锐嗅觉", "尾巴触碰"]],
  ["sci", "蚕宝宝最爱吃的叶子是？", "桑叶", ["松针", "仙人掌刺", "荷叶"]],
  ["sci", "地球表面面积更大的是？", "海洋", ["沙漠", "陆地", "冰川"]],
  ["sci", "指南针静止时红色磁针通常指向？", "北方", ["东方", "西方", "天上"]],
  ["sci", "青蛙小时候生活在水里叫什么？", "蝌蚪", ["毛毛虫", "孑孓", "蛹"]],
  ["cs", "过马路时应该走哪里最安全？", "人行横道（斑马线）", ["车流中间", "绿化带护栏上", "大货车盲区"]],
  ["cs", "遇到红绿灯亮起红灯时应该？", "停在停止线内等待", ["趁没车快跑过去", "站在马路中间等", "闭上眼睛走"]],
  ["cs", "发现火情需要拨打哪个紧急电话？", "119", ["114", "12121", "12315"]],
  ["cs", "有人受伤急需救护车应拨打？", "120", ["119", "122", "12306"]],
  ["cs", "雷雨天在户外，下面哪种做法更安全？", "远离大树躲进室内", ["站在大树下避雨", "举着金属雨伞奔跑", "去空旷山顶看闪电"]],
  ["cs", "陌生人给你零食让你跟他走，应该？", "坚决拒绝并告诉家长或老师", ["收下零食跟着走", "替他保守秘密", "自己一个人跟去看看"]],
  ["cs", "用湿手去插拔电源插头会怎样？", "容易触电，非常危险", ["更省电", "插头更干净", "电器运行更快"]],
  ["cs", "乘坐小汽车时小朋友应该？", "系好安全带或坐安全座椅", ["把头伸出车窗外", "在后排站着蹦跳", "去拉方向盘"]]
];

export function toSimplified(text) {
  return String(text || "").replace(/[\u3400-\u9fff]/g, (ch) => T2S[ch] || ch);
}

function hashHex(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function cleanAuthor(raw) {
  return toSimplified(String(raw || "").replace(/[（(][^）)]*[）)]/g, "").trim());
}

function splitLines(paragraphs) {
  return toSimplified((paragraphs || []).join(""))
    .split(/[，。？！；、]/)
    .map((s) => s.replace(/\s+/g, "").trim())
    .filter(Boolean);
}

function poemId(prefix, title, author) {
  return `auto:${prefix}:${hashHex(`${prefix}:${title}:${author}`)}`;
}

function collectPoems(data, prefix) {
  const poems = [];
  for (const group of data?.content || []) {
    const type = String(group.type || "");
    if (!/绝句|絕句/.test(type)) continue;
    for (const item of group.content || []) {
      const title = toSimplified(item.chapter || item.subchapter || "");
      const author = cleanAuthor(item.author);
      const lines = splitLines(item.paragraphs);
      if (!title || !author || lines.length < 4) continue;
      if (lines.some((line) => line.length < 4 || line.length > 8 || BLOCKED.test(line))) continue;
      poems.push({ prefix, title, author, lines: lines.slice(0, 4) });
    }
  }
  return poems;
}

function shuffleCopy(list, rnd) {
  const bag = list.slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function pickDistractors(pool, answer, count, rnd) {
  const out = [];
  const used = new Set([answer]);
  for (const item of shuffleCopy(pool, rnd)) {
    if (!item || used.has(item)) continue;
    used.add(item);
    out.push(item);
    if (out.length === count) break;
  }
  return out;
}

function makeQuestion(id, subject, stem, answer, distractors) {
  const choices = [answer, ...distractors];
  if (choices.length !== 4 || new Set(choices).size !== 4) return null;
  return { id, subject, stem, choices, answer: 0, fixed: true };
}

export function refreshSlot(now = Date.now()) {
  return Math.floor(now / SLOT_MS);
}

function poemQuestions(poems, rnd) {
  const linesByLen = new Map();
  const authors = [...new Set(poems.map((p) => p.author))];
  for (const poem of poems) {
    for (const line of poem.lines) {
      const bag = linesByLen.get(line.length) || [];
      bag.push(line);
      linesByLen.set(line.length, bag);
    }
  }
  const questions = [];
  for (const poem of poems) {
    const base = poemId(poem.prefix, poem.title, poem.author);
    const nextIdx = Math.floor(rnd() * 3);
    const next = poem.lines[nextIdx + 1];
    const nextDistractors = pickDistractors(linesByLen.get(next.length) || [], next, 3, rnd);
    const nextQ = makeQuestion(
      `${base}:n${nextIdx}`,
      "语文",
      `“${poem.lines[nextIdx]}”的下一句是？`,
      next,
      nextDistractors
    );
    if (nextQ) questions.push(nextQ);

    const authorDistractors = pickDistractors(authors, poem.author, 3, rnd);
    const authorQ = makeQuestion(
      `${base}:who`,
      "语文",
      `《${poem.title}》的作者是？`,
      poem.author,
      authorDistractors
    );
    if (authorQ) questions.push(authorQ);
  }
  return questions;
}

function sanzijingQuestions(data, rnd) {
  const lines = [];
  for (const para of data?.paragraphs || []) {
    for (const part of toSimplified(para).split(/[，。？]/)) {
      const line = part.trim();
      if (line.length === 3 && !BLOCKED.test(line)) lines.push(line);
    }
  }
  const questions = [];
  for (let i = 0; i < lines.length - 1; i++) {
    const distractors = pickDistractors(lines, lines[i + 1], 3, rnd);
    const q = makeQuestion(
      `auto:szj:${hashHex(lines[i])}`,
      "语文",
      `“${lines[i]}”的下一句是？`,
      lines[i + 1],
      distractors
    );
    if (q) questions.push(q);
  }
  return questions;
}

function curatedQuestions(rnd) {
  const zhMeanings = EN_WORDS.map((w) => w[1]);
  const vocab = shuffleCopy(EN_WORDS, rnd).slice(0, 14).map(([en, zh]) =>
    makeQuestion(
      `auto:en:${en}`,
      "英语",
      `英文单词 “${en}” 的意思是？`,
      zh,
      pickDistractors(zhMeanings, zh, 3, rnd)
    )
  );
  const facts = shuffleCopy(EXTRA_FACTS, rnd).slice(0, 12).map(([kind, stem, ans, wrong]) =>
    makeQuestion(
      `auto:${kind}:${hashHex(stem)}`,
      kind === "sci" ? "科学" : "常识",
      stem,
      ans,
      wrong
    )
  );
  return [...vocab, ...facts].filter(Boolean);
}

async function fetchJsonWithFallback(subpath) {
  let lastErr = null;
  for (const base of CDN_BASES) {
    try {
      const signal = typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(5500) : undefined;
      const res = await fetch(`${base}${subpath}`, {
        headers: { Accept: "application/json" },
        signal
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(lastErr?.message || "拉取题源失败");
}

export async function extractElementaryQuestions(now = Date.now()) {
  const rnd = mulberry32((refreshSlot(now) ^ 0x9e3779b9) >>> 0);
  const poems = [];
  const errors = [];

  await Promise.all(
    POETRY_PATHS.map(async ([prefix, path]) => {
      try {
        const data = await fetchJsonWithFallback(path);
        poems.push(...collectPoems(data, prefix));
      } catch (err) {
        errors.push(err?.message || "诗文拉取失败");
      }
    })
  );

  let sanzijing = [];
  try {
    sanzijing = sanzijingQuestions(await fetchJsonWithFallback(SANZIJING_PATH), rnd);
  } catch (err) {
    errors.push(err?.message || "三字经拉取失败");
  }

  const pickedPoems = shuffleCopy(poemQuestions(poems, rnd), rnd).slice(0, 72);
  const pickedSanzijing = shuffleCopy(sanzijing, rnd).slice(0, 24);
  const questions = [
    ...pickedPoems,
    ...pickedSanzijing,
    ...curatedQuestions(rnd)
  ];

  const uniq = [];
  const seen = new Set();
  for (const q of questions) {
    if (!q || seen.has(q.id) || seen.has(q.stem)) continue;
    seen.add(q.id);
    seen.add(q.stem);
    uniq.push(q);
  }
  return { questions: uniq, poemCount: poems.length, errors };
}
