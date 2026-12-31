import { authenticate, jsonResp, randomRoomCode } from "../../shared/api-utils.js";
import { Game, MODE_ONLINE } from "../../shared/chess/game.js";
import { Move } from "../../shared/chess/move.js";

const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const AUTH_OPTS = { missingMsg: "先登录再对战", invalidMsg: "请重新登录" };

let tableReady = false;

async function ensureTable(env) {
  if (tableReady) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS chess_matches (
      code TEXT PRIMARY KEY,
      host_id TEXT NOT NULL,
      host_name TEXT NOT NULL,
      guest_id TEXT,
      guest_name TEXT,
      status TEXT NOT NULL DEFAULT 'waiting',
      moves_json TEXT NOT NULL DEFAULT '[]',
      result TEXT NOT NULL DEFAULT '*',
      winner_id TEXT,
      end_reason TEXT,
      resigned_color INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `).run();
  tableReady = true;
}

async function makeRoomCode(env) {
  for (let i = 0; i < 16; i++) {
    const code = randomRoomCode();
    const hit = await env.DB.prepare("SELECT code FROM chess_matches WHERE code = ?").bind(code).first();
    if (!hit) return code;
  }
  throw new Error("房间号生成失败");
}

async function cleanupOldRooms(env, now) {
  await env.DB.prepare("DELETE FROM chess_matches WHERE created_at < ?").bind(now - ROOM_TTL_MS).run();
}

function parseMoves(raw) {
  try {
    const arr = JSON.parse(raw || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function rebuild(row) {
  const names = {
    white: row.host_name,
    black: row.guest_name || "等待好友"
  };
  const extra = {
    mode: MODE_ONLINE,
    playerColor: 1,
    startedAt: row.created_at,
    names
  };
  if (row.resigned_color) extra.resigned = row.winner_id === row.host_id ? 1 : -1;
  return Game.fromMoves(parseMoves(row.moves_json), extra);
}

function publicMatch(row, meId) {
  const game = rebuild(row);
  const myColor = row.host_id === meId ? 1 : row.guest_id === meId ? -1 : 0;
  return {
    ok: true,
    code: row.code,
    status: row.status,
    hostId: row.host_id,
    guestId: row.guest_id,
    hostName: row.host_name,
    guestName: row.guest_name,
    myColor,
    meId,
    moves: parseMoves(row.moves_json),
    turn: game ? game.e.turn : 1,
    result: row.result,
    winnerId: row.winner_id,
    endReason: row.end_reason,
    resignedColor: row.resigned_color,
    updatedAt: row.updated_at
  };
}

async function loadMatch(env, code) {
  return env.DB.prepare("SELECT * FROM chess_matches WHERE code = ?").bind(code).first();
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResp({ ok: false, error: "云端数据库还没准备好" }, 503);
  try {
    await ensureTable(env);
    const auth = await authenticate(request, env, AUTH_OPTS);
    if (auth.error) return jsonResp({ ok: false, error: auth.error }, auth.status);
    const code = String(new URL(request.url).searchParams.get("code") || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) return jsonResp({ ok: false, error: "房间号不对" }, 400);
    const row = await loadMatch(env, code);
    if (!row) return jsonResp({ ok: false, error: "找不到这个房间" }, 404);
    if (row.host_id !== auth.row.id && row.guest_id !== auth.row.id) {
      return jsonResp({ ok: false, error: "你不在这个房间里" }, 403);
    }
    return jsonResp(publicMatch(row, auth.row.id));
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "读取房间失败" }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResp({ ok: false, error: "云端数据库还没准备好" }, 503);
  try {
    await ensureTable(env);
    const auth = await authenticate(request, env, AUTH_OPTS);
    if (auth.error) return jsonResp({ ok: false, error: auth.error }, auth.status);

    const body = await request.json();
    const action = String(body.action || "");
    const now = Date.now();
    await cleanupOldRooms(env, now);

    if (action === "create") {
      const code = await makeRoomCode(env);
      await env.DB.prepare(
        `INSERT INTO chess_matches
         (code, host_id, host_name, guest_id, guest_name, status, moves_json, result, winner_id, end_reason, resigned_color, created_at, updated_at)
         VALUES (?, ?, ?, NULL, NULL, 'waiting', '[]', '*', NULL, NULL, NULL, ?, ?)`
      ).bind(code, auth.row.id, auth.row.nickname, now, now).run();
      const row = await loadMatch(env, code);
      return jsonResp(publicMatch(row, auth.row.id));
    }

    const code = String(body.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) return jsonResp({ ok: false, error: "房间号是 4 位" }, 400);
    let row = await loadMatch(env, code);
    if (!row) return jsonResp({ ok: false, error: "找不到这个房间" }, 404);

    if (action === "join") {
      if (row.host_id === auth.row.id) return jsonResp(publicMatch(row, auth.row.id));
      if (row.guest_id && row.guest_id !== auth.row.id) {
        return jsonResp({ ok: false, error: "房间已经满了" }, 409);
      }
      if (row.status !== "waiting" && row.guest_id !== auth.row.id) {
        return jsonResp({ ok: false, error: "这局已经开始了" }, 409);
      }
      if (!row.guest_id) {
        await env.DB.prepare(
          "UPDATE chess_matches SET guest_id = ?, guest_name = ?, status = 'playing', updated_at = ? WHERE code = ? AND guest_id IS NULL"
        ).bind(auth.row.id, auth.row.nickname, now, code).run();
      }
      row = await loadMatch(env, code);
      return jsonResp(publicMatch(row, auth.row.id));
    }

    if (row.host_id !== auth.row.id && row.guest_id !== auth.row.id) {
      return jsonResp({ ok: false, error: "你不在这个房间里" }, 403);
    }

    if (action === "move") {
      if (row.status !== "playing") return jsonResp({ ok: false, error: "对局还没开始" }, 409);
      const game = rebuild(row);
      if (!game || game.isOver()) return jsonResp({ ok: false, error: "这局已经结束了" }, 409);
      const myColor = row.host_id === auth.row.id ? 1 : -1;
      if (game.e.turn !== myColor) return jsonResp({ ok: false, error: "还没轮到你" }, 409);
      const want = new Move(Number(body.from), Number(body.to), Number(body.flag) || 0, Number(body.promo) || 0);
      const found = game.legalMoves().find((m) => m.same(want));
      if (!found) return jsonResp({ ok: false, error: "这步棋不合法" }, 400);
      game.play(found);
      const moves = parseMoves(row.moves_json);
      moves.push(found.toJSON());
      let status = "playing";
      let winnerId = null;
      let endReason = null;
      if (game.isOver()) {
        status = "finished";
        endReason = game.endReason();
        if (game.winner > 0) winnerId = row.host_id;
        else if (game.winner < 0) winnerId = row.guest_id;
      }
      const prev = row.moves_json;
      const updated = await env.DB.prepare(
        `UPDATE chess_matches
         SET moves_json = ?, status = ?, result = ?, winner_id = ?, end_reason = ?, updated_at = ?
         WHERE code = ? AND moves_json = ? AND status = 'playing'`
      ).bind(JSON.stringify(moves), status, game.result, winnerId, endReason, now, code, prev).run();
      if (!updated.meta?.changes) return jsonResp({ ok: false, error: "棋盘刚刚变了，请再试一次" }, 409);
      row = await loadMatch(env, code);
      return jsonResp(publicMatch(row, auth.row.id));
    }

    if (action === "resign") {
      if (row.status !== "playing") return jsonResp({ ok: false, error: "对局还没开始" }, 409);
      const myColor = row.host_id === auth.row.id ? 1 : -1;
      const winnerId = myColor > 0 ? row.guest_id : row.host_id;
      const result = myColor > 0 ? "0-1" : "1-0";
      await env.DB.prepare(
        `UPDATE chess_matches
         SET status = 'finished', result = ?, winner_id = ?, end_reason = '认输', resigned_color = ?, updated_at = ?
         WHERE code = ? AND status = 'playing'`
      ).bind(result, winnerId, myColor, now, code).run();
      row = await loadMatch(env, code);
      return jsonResp(publicMatch(row, auth.row.id));
    }

    return jsonResp({ ok: false, error: "未知操作" }, 400);
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "对战失败" }, 500);
  }
}
