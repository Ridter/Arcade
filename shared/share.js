export function battleShareUrl(game, code) {
  const path = game === "chess" ? "/games/chess/" : "/games/typing/";
  return `${location.origin}${path}?battle=${encodeURIComponent(String(code || "").trim().toUpperCase())}`;
}

export function battleInviteText(game, code) {
  const room = String(code || "").trim().toUpperCase();
  return game === "chess"
    ? `来 Kid Arcade 和我下一盘国际象棋！房间 ${room}`
    : `来 Kid Arcade 和我比打字！房间 ${room}`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {}
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.left = "-9999px";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {}
  area.remove();
  return ok;
}

export async function shareBattleInvite(game, code) {
  const url = battleShareUrl(game, code);
  const text = battleInviteText(game, code);
  if (navigator.share) {
    try {
      await navigator.share({ title: "Kid Arcade", text, url });
      return "shared";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
    }
  }
  return (await copyText(`${text}\n${url}`)) ? "copied" : "failed";
}

export function lobbyJoinUrl(game, code) {
  return `/?join=${encodeURIComponent(game)}&battle=${encodeURIComponent(String(code || "").trim().toUpperCase())}`;
}
