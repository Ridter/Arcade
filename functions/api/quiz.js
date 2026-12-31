import { jsonResp } from "../../shared/api-utils.js";
import SEED from "../../shared/chess/quiz-seed.json";
import { extractElementaryQuestions, refreshSlot } from "../../shared/chess/quiz-extract.js";

const LOCK_TTL_MS = 60 * 1000;
let tablesReady = false;
let inflightRefresh = null;

function parseChoices(raw) {
  try {
    const arr = JSON.parse(raw || "[]");
    return Array.isArray(arr) ? arr.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

function publicQuestion(row) {
  return {
    id: row.id,
    subject: row.subject,
    stem: row.stem,
    choices: parseChoices(row.choices_json),
    answer: Number(row.answer) || 0,
    fixed: true
  };
}

async function ensureTables(env) {
  if (tablesReady) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS quiz_questions (
      id TEXT PRIMARY KEY,
      subject TEXT NOT NULL,
      stem TEXT NOT NULL,
      choices_json TEXT NOT NULL,
      answer INTEGER NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    )
  `).run();
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS quiz_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `).run();
  tablesReady = true;
}

async function seedIfEmpty(env) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM quiz_questions WHERE id NOT LIKE 'auto:%'").first();
  if (Number(row?.n) > 0) return;
  const now = Date.now();
  const stmt = env.DB.prepare(
    `INSERT OR REPLACE INTO quiz_questions
     (id, subject, stem, choices_json, answer, enabled, sort_order, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
  );
  for (let i = 0; i < SEED.length; i += 40) {
    const chunk = SEED.slice(i, i + 40).map((q, idx) =>
      stmt.bind(q.id, q.subject, q.stem, JSON.stringify(q.choices), Number(q.answer) || 0, i + idx, now)
    );
    await env.DB.batch(chunk);
  }
}

async function readMeta(env, key) {
  const row = await env.DB.prepare("SELECT value FROM quiz_meta WHERE key = ?").bind(key).first();
  return row?.value || "";
}

async function writeMeta(env, key, value) {
  await env.DB.prepare(
    "INSERT INTO quiz_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(key, String(value)).run();
}

async function autoCount(env) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM quiz_questions WHERE enabled = 1 AND id LIKE 'auto:%'"
  ).first();
  return Number(row?.n) || 0;
}

async function tryAcquireLock(env, now) {
  const lockedUntil = Number(await readMeta(env, "refresh_lock")) || 0;
  if (lockedUntil > now) return false;
  await writeMeta(env, "refresh_lock", String(now + LOCK_TTL_MS));
  return true;
}

async function refreshBank(env) {
  const now = Date.now();
  if (!(await tryAcquireLock(env, now))) return null;
  try {
    const extracted = await extractElementaryQuestions(now);
    if (!extracted.questions.length) {
      await writeMeta(env, "last_error", extracted.errors.join("；") || "没有提取到新题");
      return extracted;
    }

    await env.DB.prepare("DELETE FROM quiz_questions WHERE id LIKE 'auto:%'").run();
    const stmt = env.DB.prepare(
      `INSERT OR REPLACE INTO quiz_questions
       (id, subject, stem, choices_json, answer, enabled, sort_order, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
    );
    for (let i = 0; i < extracted.questions.length; i += 40) {
      const chunk = extracted.questions.slice(i, i + 40).map((q, idx) =>
        stmt.bind(q.id, q.subject, q.stem, JSON.stringify(q.choices), q.answer, 1000 + i + idx, now)
      );
      await env.DB.batch(chunk);
    }
    await writeMeta(env, "last_slot", String(refreshSlot(now)));
    await writeMeta(env, "last_refresh", String(now));
    await writeMeta(env, "last_error", extracted.errors.join("；"));
    await writeMeta(env, "auto_count", String(extracted.questions.length));
    return extracted;
  } finally {
    await writeMeta(env, "refresh_lock", "0").catch(() => {});
  }
}

async function maybeRefresh(env, waitUntil) {
  const now = Date.now();
  const lastSlot = Number(await readMeta(env, "last_slot")) || 0;
  const autos = await autoCount(env);
  const stale = lastSlot !== refreshSlot(now) || autos === 0;
  if (!stale) return;

  if (!inflightRefresh) {
    inflightRefresh = refreshBank(env)
      .catch(async (err) => {
        await writeMeta(env, "last_error", err?.message || "自动更新失败").catch(() => {});
      })
      .finally(() => {
        inflightRefresh = null;
      });
  }

  if (autos === 0) await inflightRefresh;
  else if (typeof waitUntil === "function") waitUntil(inflightRefresh);
  else await inflightRefresh;
}

async function listEnabled(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, subject, stem, choices_json, answer FROM quiz_questions WHERE enabled = 1 ORDER BY sort_order ASC, id ASC"
  ).all();
  return results || [];
}

async function bankVersion(env) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS n, MAX(updated_at) AS updated_at FROM quiz_questions WHERE enabled = 1"
  ).first();
  return { count: Number(row?.n) || 0, version: Number(row?.updated_at) || 0 };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env.DB) return jsonResp({ ok: false, error: "云端数据库还没准备好" }, 503);
  try {
    await ensureTables(env);
    await seedIfEmpty(env);
    await maybeRefresh(env, context.waitUntil?.bind(context));

    const meta = await bankVersion(env);
    const clientVersion = Number(new URL(request.url).searchParams.get("v")) || 0;
    if (clientVersion > 0 && clientVersion === meta.version && meta.count > 0) {
      return jsonResp({
        ok: true,
        unchanged: true,
        version: meta.version
      });
    }

    const rows = await listEnabled(env);
    return jsonResp({
      ok: true,
      version: meta.version,
      refreshedAt: Number(await readMeta(env, "last_refresh")) || 0,
      questions: rows.map(publicQuestion)
    });
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "题库读取失败" }, 500);
  }
}

export async function onRequestPost() {
  return jsonResp({ ok: false, error: "题库会自动更新" }, 405);
}
