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

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const BATTLE_LEN = 40;

async function authenticate(request, env) {
  const rawId = request.headers.get("X-Player-Id") || "";
  const token = request.headers.get("X-Player-Token") || "";
  let id = "";
  try {
    id = decodeURIComponent(rawId).trim().toLowerCase();
  } catch {
    id = "";
  }
  if (!id || !token) return { error: "先登录再对战", status: 401 };

  const row = await env.DB.prepare(
    "SELECT id, nickname, pin_hash FROM players WHERE id = ?"
  ).bind(id).first();
  if (!row) return { error: "账号不存在", status: 404 };
  const expectedToken = await sha256Hex(`${row.pin_hash}:session_v1`);
  if (expectedToken !== token) return { error: "请重新登录", status: 401 };
  return { row };
}

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes).map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

async function makeRoomCode(env) {
  for (let i = 0; i < 16; i++) {
    const code = randomCode();
    const hit = await env.DB.prepare("SELECT code FROM battle_rooms WHERE code = ?").bind(code).first();
    if (!hit) return code;
  }
  throw new Error("房间号生成失败");
}

async function loadRoom(env, code) {
  const room = await env.DB.prepare("SELECT * FROM battle_rooms WHERE code = ?").bind(code).first();
  if (!room) return null;
  const { results } = await env.DB.prepare(
    "SELECT player_id, nickname, tape_idx, hits, misses, finished, finish_ms, updated_at FROM battle_racers WHERE room_code = ?"
  ).bind(code).all();
  return { room, racers: results || [] };
}

function publicRoom(room, racers, meId) {
  return {
    ok: true,
    code: room.code,
    status: room.status,
    courseId: room.course_id,
    speedKey: room.speed_key,
    seed: room.seed,
    startAt: room.start_at,
    winnerId: room.winner_id,
    battleLen: BATTLE_LEN,
    hostId: room.host_id,
    guestId: room.guest_id,
    meId,
    racers: racers.map((r) => ({
      id: r.player_id,
      nickname: r.nickname,
      tapeIdx: r.tape_idx,
      hits: r.hits,
      misses: r.misses,
      finished: !!r.finished,
      finishMs: r.finish_ms,
      updatedAt: r.updated_at
    }))
  };
}

async function cleanupOldRooms(env, now) {
  await env.DB.prepare("DELETE FROM battle_racers WHERE room_code IN (SELECT code FROM battle_rooms WHERE created_at < ?)").bind(now - ROOM_TTL_MS).run();
  await env.DB.prepare("DELETE FROM battle_rooms WHERE created_at < ?").bind(now - ROOM_TTL_MS).run();
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResp({ ok: false, error: "云端数据库还没准备好" }, 503);
  try {
    const auth = await authenticate(request, env);
    if (auth.error) return jsonResp({ ok: false, error: auth.error }, auth.status);
    const code = String(new URL(request.url).searchParams.get("code") || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) return jsonResp({ ok: false, error: "房间号不对" }, 400);
    const packed = await loadRoom(env, code);
    if (!packed) return jsonResp({ ok: false, error: "找不到这个房间" }, 404);
    const inRoom = packed.racers.some((r) => r.player_id === auth.row.id);
    if (!inRoom) return jsonResp({ ok: false, error: "你不在这个房间里" }, 403);
    return jsonResp(publicRoom(packed.room, packed.racers, auth.row.id));
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "读取房间失败" }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResp({ ok: false, error: "云端数据库还没准备好" }, 503);
  try {
    const auth = await authenticate(request, env);
    if (auth.error) return jsonResp({ ok: false, error: auth.error }, auth.status);

    const body = await request.json();
    const action = String(body.action || "");
    const now = Date.now();
    await cleanupOldRooms(env, now);

    if (action === "create") {
      const courseId = Math.max(1, Math.min(9, Number(body.courseId) || 1));
      const speedKey = ["easy", "normal", "fast"].includes(body.speedKey) ? body.speedKey : "easy";
      const code = await makeRoomCode(env);
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
      await env.DB.prepare(
        `INSERT INTO battle_rooms (code, host_id, guest_id, status, course_id, speed_key, seed, start_at, winner_id, created_at, updated_at)
         VALUES (?, ?, NULL, 'waiting', ?, ?, ?, NULL, NULL, ?, ?)`
      ).bind(code, auth.row.id, courseId, speedKey, seed, now, now).run();
      await env.DB.prepare(
        `INSERT INTO battle_racers (room_code, player_id, nickname, tape_idx, hits, misses, finished, finish_ms, updated_at)
         VALUES (?, ?, ?, 0, 0, 0, 0, NULL, ?)`
      ).bind(code, auth.row.id, auth.row.nickname, now).run();
      const packed = await loadRoom(env, code);
      return jsonResp(publicRoom(packed.room, packed.racers, auth.row.id));
    }

    const code = String(body.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) return jsonResp({ ok: false, error: "房间号是 4 位" }, 400);
    const packed = await loadRoom(env, code);
    if (!packed) return jsonResp({ ok: false, error: "找不到这个房间" }, 404);
    const room = packed.room;

    if (action === "join") {
      if (room.status !== "waiting") return jsonResp({ ok: false, error: "这局已经开始了" }, 409);
      if (room.host_id === auth.row.id) {
        return jsonResp(publicRoom(room, packed.racers, auth.row.id));
      }
      if (room.guest_id && room.guest_id !== auth.row.id) {
        return jsonResp({ ok: false, error: "房间已经满了" }, 409);
      }
      if (!room.guest_id) {
        await env.DB.prepare(
          "UPDATE battle_rooms SET guest_id = ?, updated_at = ? WHERE code = ?"
        ).bind(auth.row.id, now, code).run();
        await env.DB.prepare(
          `INSERT INTO battle_racers (room_code, player_id, nickname, tape_idx, hits, misses, finished, finish_ms, updated_at)
           VALUES (?, ?, ?, 0, 0, 0, 0, NULL, ?)`
        ).bind(code, auth.row.id, auth.row.nickname, now).run();
      }
      const next = await loadRoom(env, code);
      return jsonResp(publicRoom(next.room, next.racers, auth.row.id));
    }

    const inRoom = packed.racers.some((r) => r.player_id === auth.row.id);
    if (!inRoom) return jsonResp({ ok: false, error: "你不在这个房间里" }, 403);

    if (action === "start") {
      if (room.host_id !== auth.row.id) return jsonResp({ ok: false, error: "等房主开始" }, 403);
      if (!room.guest_id) return jsonResp({ ok: false, error: "还在等好友进来" }, 409);
      if (room.status === "waiting") {
        await env.DB.prepare(
          "UPDATE battle_rooms SET status = 'racing', start_at = ?, updated_at = ? WHERE code = ?"
        ).bind(now + 3000, now, code).run();
      }
      const next = await loadRoom(env, code);
      return jsonResp(publicRoom(next.room, next.racers, auth.row.id));
    }

    if (action === "progress") {
      if (room.status !== "racing" && room.status !== "finished") {
        return jsonResp({ ok: false, error: "比赛还没开始" }, 409);
      }
      const tapeIdx = Math.max(0, Math.min(BATTLE_LEN, Number(body.tapeIdx) || 0));
      const hits = Math.max(0, Number(body.hits) || 0);
      const misses = Math.max(0, Number(body.misses) || 0);
      const finished = tapeIdx >= BATTLE_LEN ? 1 : 0;
      const finishMs = finished ? Math.max(0, now - (room.start_at || now)) : null;

      await env.DB.prepare(
        `UPDATE battle_racers
         SET tape_idx = ?, hits = ?, misses = ?, finished = CASE WHEN finished = 1 THEN 1 ELSE ? END,
             finish_ms = CASE WHEN finished = 1 THEN finish_ms ELSE ? END, updated_at = ?
         WHERE room_code = ? AND player_id = ?`
      ).bind(tapeIdx, hits, misses, finished, finishMs, now, code, auth.row.id).run();

      if (finished && !room.winner_id) {
        await env.DB.prepare(
          "UPDATE battle_rooms SET status = 'finished', winner_id = ?, updated_at = ? WHERE code = ? AND winner_id IS NULL"
        ).bind(auth.row.id, now, code).run();
      }

      const next = await loadRoom(env, code);
      return jsonResp(publicRoom(next.room, next.racers, auth.row.id));
    }

    return jsonResp({ ok: false, error: "未知操作" }, 400);
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "对战失败" }, 500);
  }
}
