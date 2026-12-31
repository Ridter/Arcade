const SESSION_KEY = "kidarcade_cloud_session_v1";

export function loadCloudSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (obj && obj.id && obj.nickname && obj.token) return obj;
  } catch (_) {}
  return null;
}

export function saveCloudSession(session) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch (_) {}
}

export function isHttpEnv() {
  return location.protocol === "http:" || location.protocol === "https:";
}

function authHeaders(session) {
  return {
    "X-Player-Id": encodeURIComponent(session.id),
    "X-Player-Token": session.token
  };
}

async function readJson(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    const isLocal = location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if (isLocal && text.trimStart().startsWith("<")) {
      throw new Error("后端接口未启动，请运行 npm run preview:cf 后访问 8788 端口");
    }
    if (!res.ok) {
      throw new Error(`服务暂时不可用（${res.status}），请稍后再试`);
    }
    throw new Error("服务器返回异常，请稍后再试");
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchAuthChallenge() {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch("/api/auth", { cache: "no-store" });
      const data = await readJson(res);
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "验证题加载失败");
      }
      return data;
    } catch (err) {
      lastError = err;
      if (attempt === 0) await wait(400);
    }
  }
  throw lastError;
}

export async function authPlayer({
  action,
  nickname,
  pin,
  challengeId = "",
  captcha = "",
  gameId = "",
  initialSave = null
}) {
  const res = await fetch("/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, nickname, pin, challengeId, captcha, gameId, initialSave })
  });
  const data = await readJson(res);
  if (!res.ok || !data.ok) {
    const err = new Error(data.error || "操作失败，请稍后重试");
    err.refreshChallenge = !!data.refreshChallenge;
    throw err;
  }
  const session = {
    id: data.profile.id,
    nickname: data.profile.nickname,
    token: data.token
  };
  saveCloudSession(session);
  return { session, save: data.save || null, updatedAt: data.updatedAt || Date.now() };
}

export async function fetchCloudSave(session, gameId) {
  if (!session || !isHttpEnv()) return null;
  const res = await fetch(`/api/cloud-save?gameId=${encodeURIComponent(gameId)}`, {
    cache: "no-store",
    headers: authHeaders(session)
  });
  const data = await readJson(res);
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "读取云端存档失败");
  }
  return data;
}

export async function pushCloudSave(session, gameId, saveObj, summary = null, keepalive = false) {
  if (!session || !isHttpEnv()) return null;
  const res = await fetch(`/api/cloud-save?gameId=${encodeURIComponent(gameId)}`, {
    method: "POST",
    keepalive,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(session)
    },
    body: JSON.stringify({ gameId, save: saveObj, summary })
  });
  if (keepalive) return { ok: true };
  const data = await readJson(res);
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "保存云端存档失败");
  }
  return data;
}

export async function fetchLeaderboard(gameId = "") {
  if (!isHttpEnv()) {
    return { ok: false, error: "连上网络后就能看到排行榜", list: [] };
  }
  const qs = gameId ? `?gameId=${encodeURIComponent(gameId)}` : "";
  const res = await fetch(`/api/leaderboard${qs}`, { cache: "no-store" });
  return readJson(res);
}

export async function battleRequest(session, payload) {
  if (!session) throw new Error("先登录再对战");
  const res = await fetch("/api/battle", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(session)
    },
    body: JSON.stringify(payload)
  });
  const data = await readJson(res);
  if (!res.ok || !data.ok) throw new Error(data.error || "对战失败");
  return data;
}

export async function fetchBattle(session, code) {
  if (!session) throw new Error("先登录再对战");
  const res = await fetch(`/api/battle?code=${encodeURIComponent(code)}`, {
    cache: "no-store",
    headers: authHeaders(session)
  });
  const data = await readJson(res);
  if (!res.ok || !data.ok) throw new Error(data.error || "读取房间失败");
  return data;
}

export async function chessRequest(session, payload) {
  if (!session) throw new Error("先登录再对战");
  const res = await fetch("/api/chess", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(session)
    },
    body: JSON.stringify(payload)
  });
  const data = await readJson(res);
  if (!res.ok || !data.ok) throw new Error(data.error || "对战失败");
  return data;
}

export async function fetchChessMatch(session, code) {
  if (!session) throw new Error("先登录再对战");
  const res = await fetch(`/api/chess?code=${encodeURIComponent(code)}`, {
    cache: "no-store",
    headers: authHeaders(session)
  });
  const data = await readJson(res);
  if (!res.ok || !data.ok) throw new Error(data.error || "读取房间失败");
  return data;
}

export function registerArcadePWA(swPath = "/sw.js") {
  if (
    "serviceWorker" in navigator &&
    (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")
  ) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register(swPath).catch(() => {});
    });
  }
}
