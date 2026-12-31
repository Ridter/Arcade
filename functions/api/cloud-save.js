// Cloudflare Pages Function: GET / POST /api/cloud-save?gameId=typing
// 按 gameId 读写当前登录玩家的云端游戏进度
import { authenticate, extractSummary, jsonResp, parseGameId } from "../../shared/api-utils.js";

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
