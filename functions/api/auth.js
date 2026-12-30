async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function extractSummary(saveObj) {
  const wins = Number(saveObj?.wins) || 0;
  const bestScore = Number(saveObj?.bestCombo ?? saveObj?.bestScore) || 0;
  const starsMap = saveObj?.courseStars && typeof saveObj.courseStars === "object" ? saveObj.courseStars : {};
  const stars = Number.isFinite(Number(saveObj?.totalStars))
    ? Number(saveObj.totalStars)
    : Object.values(starsMap).reduce((sum, v) => sum + Math.max(0, Math.min(3, Number(v) || 0)), 0);
  let rankName = typeof saveObj?.rankName === "string" && saveObj.rankName ? saveObj.rankName : "见习小警官";
  if (!saveObj?.rankName) {
    if (wins >= 20) rankName = "键盘大英雄";
    else if (wins >= 10) rankName = "王牌警长";
    else if (wins >= 5) rankName = "飞车警探";
    else if (wins >= 2) rankName = "巡逻警员";
  }
  return { wins, stars, bestScore, rankName };
}

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function makeUnique(env, sql, factory) {
  for (let i = 0; i < 16; i++) {
    const value = factory();
    const hit = await env.DB.prepare(sql).bind(value).first();
    if (!hit) return value;
  }
  throw new Error("编号生成失败，请再试一次");
}

async function pinHashFor(id, pin) {
  return sha256Hex(`${id}:${pin}:kidarcade_v1`);
}

async function loadSave(env, playerId, gameId) {
  if (!gameId) return { save: null, updatedAt: Date.now() };
  const saveRow = await env.DB.prepare(
    "SELECT save_json, updated_at FROM game_saves WHERE player_id = ? AND game_id = ?"
  ).bind(playerId, gameId).first();
  if (!saveRow) return { save: null, updatedAt: Date.now() };
  try {
    return { save: JSON.parse(saveRow.save_json || "{}"), updatedAt: saveRow.updated_at };
  } catch {
    return { save: {}, updatedAt: saveRow.updated_at };
  }
}

function sessionPayload(player, token, save, updatedAt) {
  return {
    ok: true,
    profile: {
      id: player.id,
      nickname: player.nickname
    },
    token,
    save,
    updatedAt
  };
}

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const MAX_FAILS = 6;
const LOCK_MS = 10 * 60 * 1000;

function clientIp(request) {
  return request.headers.get("CF-Connecting-IP")
    || request.headers.get("X-Forwarded-For")
    || "local";
}

function randomChallengeId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function createChallenge(env) {
  const left = 1 + (crypto.getRandomValues(new Uint8Array(1))[0] % 9);
  const right = 1 + (crypto.getRandomValues(new Uint8Array(1))[0] % 9);
  const answer = String(left + right);
  const id = randomChallengeId();
  const now = Date.now();
  await env.DB.prepare("DELETE FROM auth_challenges WHERE expires_at < ?").bind(now).run();
  await env.DB.prepare(
    "INSERT INTO auth_challenges (id, answer_hash, expires_at) VALUES (?, ?, ?)"
  ).bind(id, await sha256Hex(`${id}:${answer}:captcha_v1`), now + CHALLENGE_TTL_MS).run();
  return { challengeId: id, question: `${left} + ${right} = ?` };
}

async function consumeChallenge(env, challengeId, captcha) {
  const id = String(challengeId || "").trim();
  const answer = String(captcha || "").trim();
  if (!id || !/^\d{1,2}$/.test(answer)) {
    return { ok: false, error: "先算出验证题的答案" };
  }
  const row = await env.DB.prepare(
    "SELECT id, answer_hash, expires_at FROM auth_challenges WHERE id = ?"
  ).bind(id).first();
  await env.DB.prepare("DELETE FROM auth_challenges WHERE id = ?").bind(id).run();
  if (!row || row.expires_at < Date.now()) {
    return { ok: false, error: "验证题过期了，请换一题" };
  }
  const expected = await sha256Hex(`${id}:${answer}:captcha_v1`);
  if (expected !== row.answer_hash) {
    return { ok: false, error: "验证题算错了，再试一次" };
  }
  return { ok: true };
}

async function readAttempt(env, ip, nicknameKey) {
  return env.DB.prepare(
    "SELECT fail_count, locked_until FROM auth_attempts WHERE ip = ? AND nickname_key = ?"
  ).bind(ip, nicknameKey).first();
}

async function assertNotLocked(env, ip, nicknameKey) {
  const row = await readAttempt(env, ip, nicknameKey);
  if (row && row.locked_until > Date.now()) {
    const mins = Math.max(1, Math.ceil((row.locked_until - Date.now()) / 60000));
    return { ok: false, error: `试太多次了，请 ${mins} 分钟后再登录` };
  }
  return { ok: true };
}

async function recordFail(env, ip, nicknameKey) {
  const now = Date.now();
  const row = await readAttempt(env, ip, nicknameKey);
  const failCount = (row?.fail_count || 0) + 1;
  const lockedUntil = failCount >= MAX_FAILS ? now + LOCK_MS : 0;
  await env.DB.prepare(
    `INSERT INTO auth_attempts (ip, nickname_key, fail_count, locked_until, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(ip, nickname_key) DO UPDATE SET
       fail_count = excluded.fail_count,
       locked_until = excluded.locked_until,
       updated_at = excluded.updated_at`
  ).bind(ip, nicknameKey, failCount, lockedUntil, now).run();
}

async function clearFails(env, ip, nicknameKey) {
  await env.DB.prepare(
    "DELETE FROM auth_attempts WHERE ip = ? AND nickname_key = ?"
  ).bind(ip, nicknameKey).run();
}

export async function onRequestGet({ env }) {
  if (!env.DB) {
    return jsonResp({ ok: false, error: "云端数据库还没准备好" }, 503);
  }
  try {
    const challenge = await createChallenge(env);
    return jsonResp({ ok: true, ...challenge });
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "验证题生成失败" }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return jsonResp({ ok: false, error: "云端数据库还没准备好" }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResp({ ok: false, error: "请求格式错误" }, 400);
  }

  const action = body.action === "register" ? "register" : "login";
  const nickname = String(body.nickname || "").trim();
  const pin = String(body.pin || "").trim();
  const gameId = String(body.gameId || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");

  if (nickname.length < 1 || nickname.length > 16) {
    return jsonResp({ ok: false, error: "昵称写 1 到 16 个字就好" }, 400);
  }
  if (!/^\d{4}$/.test(pin)) {
    return jsonResp({ ok: false, error: "密码要 4 位数字" }, 400);
  }

  const nicknameKey = nickname.toLowerCase();
  const now = Date.now();
  const ip = clientIp(request);

  try {
    const captchaCheck = await consumeChallenge(env, body.challengeId, body.captcha);
    if (!captchaCheck.ok) {
      return jsonResp({ ok: false, error: captchaCheck.error, refreshChallenge: true }, 400);
    }

    if (action === "login") {
      const lock = await assertNotLocked(env, ip, nicknameKey);
      if (!lock.ok) return jsonResp({ ok: false, error: lock.error, refreshChallenge: true }, 429);
    }

    if (action === "register") {
      const taken = await env.DB.prepare(
        "SELECT id FROM players WHERE nickname_key = ?"
      ).bind(nicknameKey).first();
      if (taken) {
        return jsonResp({ ok: false, error: "这个名字已经有人用了，换一个吧", refreshChallenge: true }, 409);
      }
      const id = await makeUnique(env, "SELECT id FROM players WHERE id = ?", randomId);
      const pinHash = await pinHashFor(id, pin);
      const token = await sha256Hex(`${pinHash}:session_v1`);

      await env.DB.prepare(
        `INSERT INTO players (id, nickname, nickname_key, pin_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).bind(id, nickname, nicknameKey, pinHash, now, now).run();

      let savedObj = null;
      if (gameId && body.initialSave && typeof body.initialSave === "object") {
        const saveStr = JSON.stringify(body.initialSave);
        if (saveStr.length <= 100000) {
          const sum = extractSummary(body.initialSave);
          await env.DB.prepare(
            `INSERT INTO game_saves (player_id, game_id, save_json, stars, wins, best_score, rank_name, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(id, gameId, saveStr, sum.stars, sum.wins, sum.bestScore, sum.rankName, now).run();
          savedObj = body.initialSave;
        }
      }

      return jsonResp(sessionPayload(
        { id, nickname },
        token,
        savedObj,
        now
      ));
    }

    const player = await env.DB.prepare(
      "SELECT id, nickname, pin_hash FROM players WHERE nickname_key = ?"
    ).bind(nicknameKey).first();

    if (!player) {
      await recordFail(env, ip, nicknameKey);
      return jsonResp({ ok: false, error: "还没有这个名字，先点注册", refreshChallenge: true }, 404);
    }

    const pinHash = await pinHashFor(player.id, pin);
    if (player.pin_hash !== pinHash) {
      await recordFail(env, ip, nicknameKey);
      return jsonResp({ ok: false, error: "密码不对，再试一次", refreshChallenge: true }, 401);
    }

    await clearFails(env, ip, nicknameKey);
    const token = await sha256Hex(`${pinHash}:session_v1`);
    const saved = await loadSave(env, player.id, gameId);
    return jsonResp(sessionPayload(player, token, saved.save, saved.updatedAt));
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "登录失败" }, 500);
  }
}
