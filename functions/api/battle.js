import { authenticate, jsonResp, randomRoomCode } from "../../shared/api-utils.js";

const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const BATTLE_LEN = 40;
const CHASE_LEAD = 10;
const THIEF_GOAL = BATTLE_LEN - CHASE_LEAD;
const COUNTDOWN_MS = 3200;
const AUTH_OPTS = { missingMsg: "先登录再对战", invalidMsg: "请重新登录" };

let schemaReady = false;

async function ensureBattleSchema(env) {
  if (schemaReady) return;
  const { results } = await env.DB.prepare("PRAGMA table_info(battle_rooms)").all();
  const cols = new Set((results || []).map((c) => c.name));
  if (!cols.has("host_role")) {
    await env.DB.prepare("ALTER TABLE battle_rooms ADD COLUMN host_role TEXT NOT NULL DEFAULT 'police'").run();
  }
  if (!cols.has("round_no")) {
    await env.DB.prepare("ALTER TABLE battle_rooms ADD COLUMN round_no INTEGER NOT NULL DEFAULT 1").run();
  }
  if (!cols.has("win_reason")) {
    await env.DB.prepare("ALTER TABLE battle_rooms ADD COLUMN win_reason TEXT").run();
  }
  schemaReady = true;
}

function normRole(role) {
  return role === "thief" ? "thief" : "police";
}

function otherRole(role) {
  return role === "police" ? "thief" : "police";
}

async function makeRoomCode(env) {
  for (let i = 0; i < 16; i++) {
    const code = randomRoomCode();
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
  const hostRole = normRole(room.host_role);
  const guestRole = otherRole(hostRole);
  const myRole = meId === room.host_id ? hostRole : guestRole;
  const roundNo = Number(room.round_no) || 1;
  return {
    ok: true,
    serverNow: Date.now(),
    code: room.code,
    status: room.status,
    courseId: room.course_id,
    speedKey: room.speed_key,
    seed: room.seed,
    roundNo,
    startAt: room.start_at,
    winnerId: room.winner_id,
    winReason: room.win_reason || null,
    battleLen: BATTLE_LEN,
    chaseLead: CHASE_LEAD,
    thiefGoal: THIEF_GOAL,
    hostId: room.host_id,
    guestId: room.guest_id,
    hostRole,
    guestRole,
    myRole,
    meId,
    racers: racers.map((r) => ({
      id: r.player_id,
      nickname: r.nickname,
      role: r.player_id === room.host_id ? hostRole : guestRole,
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
    await ensureBattleSchema(env);
    const auth = await authenticate(request, env, AUTH_OPTS);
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
    await ensureBattleSchema(env);
    const auth = await authenticate(request, env, AUTH_OPTS);
    if (auth.error) return jsonResp({ ok: false, error: auth.error }, auth.status);

    const body = await request.json();
    const action = String(body.action || "");
    const now = Date.now();
    await cleanupOldRooms(env, now);

    if (action === "create") {
      const courseId = Math.max(1, Math.min(9, Number(body.courseId) || 1));
      const speedKey = ["easy", "normal", "fast"].includes(body.speedKey) ? body.speedKey : "easy";
      const hostRole = normRole(body.hostRole);
      const code = await makeRoomCode(env);
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
      await env.DB.prepare(
        `INSERT INTO battle_rooms
         (code, host_id, guest_id, host_role, status, course_id, speed_key, seed, round_no, start_at, winner_id, win_reason, created_at, updated_at)
         VALUES (?, ?, NULL, ?, 'waiting', ?, ?, ?, 1, NULL, NULL, NULL, ?, ?)`
      ).bind(code, auth.row.id, hostRole, courseId, speedKey, seed, now, now).run();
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
      if (room.host_id === auth.row.id || room.guest_id === auth.row.id) {
        return jsonResp(publicRoom(room, packed.racers, auth.row.id));
      }
      if (room.status !== "waiting") return jsonResp({ ok: false, error: "这局已经开始了" }, 409);
      if (room.guest_id) return jsonResp({ ok: false, error: "房间已经满了" }, 409);

      await env.DB.prepare(
        "UPDATE battle_rooms SET guest_id = ?, updated_at = ? WHERE code = ? AND guest_id IS NULL"
      ).bind(auth.row.id, now, code).run();
      await env.DB.prepare(
        `INSERT OR REPLACE INTO battle_racers (room_code, player_id, nickname, tape_idx, hits, misses, finished, finish_ms, updated_at)
         VALUES (?, ?, ?, 0, 0, 0, 0, NULL, ?)`
      ).bind(code, auth.row.id, auth.row.nickname, now).run();
      const next = await loadRoom(env, code);
      return jsonResp(publicRoom(next.room, next.racers, auth.row.id));
    }

    const inRoom = packed.racers.some((r) => r.player_id === auth.row.id);
    if (!inRoom) return jsonResp({ ok: false, error: "你不在这个房间里" }, 403);

    if (action === "swap") {
      if (room.host_id !== auth.row.id) return jsonResp({ ok: false, error: "只有房主可以互换角色" }, 403);
      if (room.status !== "waiting") return jsonResp({ ok: false, error: "开跑后不能换角色啦" }, 409);
      const nextRole = otherRole(normRole(room.host_role));
      await env.DB.prepare(
        "UPDATE battle_rooms SET host_role = ?, updated_at = ? WHERE code = ?"
      ).bind(nextRole, now, code).run();
      const next = await loadRoom(env, code);
      return jsonResp(publicRoom(next.room, next.racers, auth.row.id));
    }

    if (action === "start") {
      if (room.host_id !== auth.row.id) return jsonResp({ ok: false, error: "等房主开始" }, 403);
      if (!room.guest_id) return jsonResp({ ok: false, error: "还在等好友进来" }, 409);
      if (room.status === "waiting") {
        await env.DB.prepare(
          "UPDATE battle_racers SET tape_idx = 0, hits = 0, misses = 0, finished = 0, finish_ms = NULL, updated_at = ? WHERE room_code = ?"
        ).bind(now, code).run();
        await env.DB.prepare(
          "UPDATE battle_rooms SET status = 'racing', start_at = ?, winner_id = NULL, win_reason = NULL, updated_at = ? WHERE code = ?"
        ).bind(now + COUNTDOWN_MS, now, code).run();
      }
      const next = await loadRoom(env, code);
      return jsonResp(publicRoom(next.room, next.racers, auth.row.id));
    }

    if (action === "rematch") {
      if (room.host_id !== auth.row.id) return jsonResp({ ok: false, error: "等房主开下一局" }, 403);
      if (!room.guest_id) return jsonResp({ ok: false, error: "好友不在房间里" }, 409);
      const nextRole = body.swap !== false ? otherRole(normRole(room.host_role)) : normRole(room.host_role);
      const nextRound = (Number(room.round_no) || 1) + 1;
      const nextSeed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
      await env.DB.prepare(
        "UPDATE battle_racers SET tape_idx = 0, hits = 0, misses = 0, finished = 0, finish_ms = NULL, updated_at = ? WHERE room_code = ?"
      ).bind(now, code).run();
      await env.DB.prepare(
        `UPDATE battle_rooms
         SET host_role = ?, status = 'racing', seed = ?, round_no = ?, start_at = ?, winner_id = NULL, win_reason = NULL, updated_at = ?
         WHERE code = ?`
      ).bind(nextRole, nextSeed, nextRound, now + COUNTDOWN_MS, now, code).run();
      const next = await loadRoom(env, code);
      return jsonResp(publicRoom(next.room, next.racers, auth.row.id));
    }

    if (action === "progress") {
      const currentRound = Number(room.round_no) || 1;
      if (body.roundNo != null && Number(body.roundNo) !== currentRound) {
        return jsonResp(publicRoom(room, packed.racers, auth.row.id));
      }
      if (room.status !== "racing" && room.status !== "finished") {
        return jsonResp({ ok: false, error: "比赛还没开始" }, 409);
      }

      const hostRole = normRole(room.host_role);
      const myRole = auth.row.id === room.host_id ? hostRole : otherRole(hostRole);
      const maxIdx = myRole === "thief" ? THIEF_GOAL : BATTLE_LEN;
      const tapeIdx = Math.max(0, Math.min(maxIdx, Number(body.tapeIdx) || 0));
      const hits = Math.max(0, Number(body.hits) || 0);
      const misses = Math.max(0, Number(body.misses) || 0);
      const finished = myRole === "thief" && tapeIdx >= THIEF_GOAL ? 1 : 0;
      const finishMs = finished ? Math.max(0, now - (room.start_at || now)) : null;

      await env.DB.prepare(
        `UPDATE battle_racers
         SET tape_idx = MAX(tape_idx, ?), hits = MAX(hits, ?), misses = MAX(misses, ?),
             finished = CASE WHEN finished = 1 THEN 1 ELSE ? END,
             finish_ms = CASE WHEN finished = 1 THEN finish_ms ELSE ? END,
             updated_at = ?
         WHERE room_code = ? AND player_id = ?`
      ).bind(tapeIdx, hits, misses, finished, finishMs, now, code, auth.row.id).run();

      const updated = await loadRoom(env, code);
      if (updated.room.status === "racing" && !updated.room.winner_id) {
        const policeId = hostRole === "police" ? updated.room.host_id : updated.room.guest_id;
        const thiefId = hostRole === "thief" ? updated.room.host_id : updated.room.guest_id;
        const police = updated.racers.find((r) => r.player_id === policeId);
        const thief = updated.racers.find((r) => r.player_id === thiefId);
        if (police && thief) {
          const policeTrack = Number(police.tape_idx) || 0;
          const thiefTrack = CHASE_LEAD + (Number(thief.tape_idx) || 0);
          let winnerId = null;
          let winReason = null;
          if (policeTrack >= thiefTrack) {
            winnerId = policeId;
            winReason = "caught";
          } else if (thiefTrack >= BATTLE_LEN) {
            winnerId = thiefId;
            winReason = "escaped";
          }
          if (winnerId) {
            await env.DB.prepare(
              "UPDATE battle_rooms SET status = 'finished', winner_id = ?, win_reason = ?, updated_at = ? WHERE code = ? AND winner_id IS NULL"
            ).bind(winnerId, winReason, now, code).run();
            const finalPacked = await loadRoom(env, code);
            return jsonResp(publicRoom(finalPacked.room, finalPacked.racers, auth.row.id));
          }
        }
      }

      return jsonResp(publicRoom(updated.room, updated.racers, auth.row.id));
    }

    return jsonResp({ ok: false, error: "未知操作" }, 400);
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "对战失败" }, 500);
  }
}
