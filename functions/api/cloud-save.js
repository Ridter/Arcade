// Cloudflare Pages Function: GET / POST /api/cloud-save?gameId=typing
// 按 gameId 读写当前登录玩家的云端游戏进度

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

function extractSummary(saveObj, explicit) {
  if (explicit && typeof explicit === "object") {
    return {
      stars: Number(explicit.stars) || 0,
      wins: Number(explicit.wins) || 0,
      bestScore: Number(explicit.bestScore) || 0,
      rankName: String(explicit.rankName || "见习小警官").slice(0, 24)
    };
  }
  const wins = Number(saveObj?.wins) || 0;
  const bestScore = Number(saveObj?.bestCombo ?? saveObj?.bestScore) || 0;
  const starsMap = saveObj?.courseStars && typeof saveObj.courseStars === "object" ? saveObj.courseStars : {};
  const stars = Object.values(starsMap).reduce((sum, v) => sum + Math.max(0, Math.min(3, Number(v) || 0)), 0);
  let rankName = "见习小警官";
  if (wins >= 20) rankName = "键盘大英雄";
  else if (wins >= 10) rankName = "王牌警长";
  else if (wins >= 5) rankName = "飞车警探";
  else if (wins >= 2) rankName = "巡逻警员";
  return { stars, wins, bestScore, rankName };
}

async function authenticate(request, env) {
  const rawId = request.headers.get("X-Player-Id") || "";
  const token = request.headers.get("X-Player-Token") || "";
  let id = "";
  try {
    id = decodeURIComponent(rawId).trim();
  } catch {
    id = "";
  }
  if (!id || !token) return { error: "未登录", status: 401 };

  const row = await env.DB.prepare(
    "SELECT id, nickname, pin_hash FROM players WHERE id = ?"
  ).bind(id).first();

  if (!row) return { error: "账号不存在", status: 404 };
  const expectedToken = await sha256Hex(`${row.pin_hash}:session_v1`);
  if (expectedToken !== token) return { error: "登录凭证已失效，请重新登录", status: 401 };
  return { row };
}

function parseGameId(request, fallback = "typing") {
  const url = new URL(request.url);
  const raw = url.searchParams.get("gameId") || fallback;
  return String(raw).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "") || "typing";
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResp({ ok: false, error: "云端数据库未绑定" }, 503);
  try {
    const auth = await authenticate(request, env);
    if (auth.error) return jsonResp({ ok: false, error: auth.error }, auth.status);

    const gameId = parseGameId(request);
    const saveRow = await env.DB.prepare(
      "SELECT save_json, updated_at FROM game_saves WHERE player_id = ? AND game_id = ?"
    ).bind(auth.row.id, gameId).first();

    let parsedSave = {};
    if (saveRow && saveRow.save_json) {
      try {
        parsedSave = JSON.parse(saveRow.save_json);
      } catch {
        parsedSave = {};
      }
    }

    return jsonResp({
      ok: true,
      profile: { id: auth.row.id, nickname: auth.row.nickname },
      gameId,
      save: parsedSave,
      updatedAt: saveRow ? saveRow.updated_at : 0
    });
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "读取失败" }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResp({ ok: false, error: "云端数据库未绑定" }, 503);
  try {
    const auth = await authenticate(request, env);
    if (auth.error) return jsonResp({ ok: false, error: auth.error }, auth.status);

    const payload = await request.json();
    const gameId = parseGameId(request, payload?.gameId || "typing");
    const saveObj = payload && typeof payload.save === "object" ? payload.save : payload;
    if (!saveObj || typeof saveObj !== "object") {
      return jsonResp({ ok: false, error: "无效存档格式" }, 400);
    }
    const saveStr = JSON.stringify(saveObj);
    if (saveStr.length > 100000) {
      return jsonResp({ ok: false, error: "存档过大" }, 400);
    }

    const sum = extractSummary(saveObj, payload?.summary);
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO game_saves (player_id, game_id, save_json, stars, wins, best_score, rank_name, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(player_id, game_id) DO UPDATE SET
         save_json = excluded.save_json,
         stars = excluded.stars,
         wins = excluded.wins,
         best_score = excluded.best_score,
         rank_name = excluded.rank_name,
         updated_at = excluded.updated_at`
    ).bind(auth.row.id, gameId, saveStr, sum.stars, sum.wins, sum.bestScore, sum.rankName, now).run();

    await env.DB.prepare("UPDATE players SET updated_at = ? WHERE id = ?").bind(now, auth.row.id).run();

    return jsonResp({ ok: true, gameId, updatedAt: now });
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "保存失败" }, 500);
  }
}
