const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const PIN_PATTERN = /^[A-Za-z0-9]{6}$/;
export const LEGACY_PIN_PATTERN = /^\d{4}$/;
export const PIN_ERROR = "密码要 6 位字母或数字";

export function isValidPin(pin, { allowLegacy = false } = {}) {
  const value = String(pin || "");
  return PIN_PATTERN.test(value) || (allowLegacy && LEGACY_PIN_PATTERN.test(value));
}

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export function sessionTokenFor(pinHash) {
  return sha256Hex(`${pinHash}:session_v1`);
}

export async function authenticate(
  request,
  env,
  { missingMsg = "未登录", invalidMsg = "登录凭证已失效，请重新登录" } = {}
) {
  const rawId = request.headers.get("X-Player-Id") || "";
  const token = request.headers.get("X-Player-Token") || "";
  let id = "";
  try {
    id = decodeURIComponent(rawId).trim().toLowerCase();
  } catch {
    id = "";
  }
  if (!id || !token) return { error: missingMsg, status: 401 };

  const row = await env.DB.prepare(
    "SELECT id, nickname, pin_hash FROM players WHERE id = ?"
  ).bind(id).first();
  if (!row) return { error: "账号不存在", status: 404 };

  const expectedToken = await sessionTokenFor(row.pin_hash);
  if (expectedToken !== token) return { error: invalidMsg, status: 401 };
  return { row };
}

export function parseGameId(request, fallback = "typing") {
  const url = new URL(request.url);
  const raw = url.searchParams.get("gameId") || fallback;
  return String(raw).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "") || fallback;
}

export function randomRoomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function extractSummary(saveObj, explicit = null) {
  if (explicit && typeof explicit === "object") {
    return {
      stars: Number(explicit.stars) || 0,
      wins: Number(explicit.wins) || 0,
      bestScore: Number(explicit.bestScore) || 0,
      rankName: String(explicit.rankName || "小玩家").slice(0, 24)
    };
  }
  if (saveObj && (saveObj.game === "chess" || saveObj.draws != null)) {
    const wins = Number(saveObj.wins) || 0;
    const stars = Number(saveObj.stars) || 0;
    return {
      stars,
      wins,
      bestScore: Number(saveObj.bestScore) || wins,
      rankName: String(saveObj.rankName || "棋盘新朋友").slice(0, 24)
    };
  }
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
  return { stars, wins, bestScore, rankName: rankName.slice(0, 24) };
}
