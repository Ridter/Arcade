import {
  loadCloudSession,
  saveCloudSession,
  authPlayer,
  fetchAuthChallenge,
  fetchLeaderboard,
  battleRequest,
  registerArcadePWA
} from "./shared/arcade-sdk.js";

let session = loadCloudSession();
let authMode = "login";
let battleMode = "create";
let pendingBattle = false;
let challengeId = "";

const el = {
  btnAccount: document.getElementById("btn-lobby-account"),
  playerLabel: document.getElementById("lobby-player-label"),
  btnLb: document.getElementById("btn-lobby-lb"),
  btnBattle: document.getElementById("btn-battle"),
  modal: document.getElementById("lobby-modal"),
  modalTitle: document.getElementById("modal-title"),
  btnClose: document.getElementById("btn-close-modal"),
  panelProfile: document.getElementById("panel-profile"),
  panelLb: document.getElementById("panel-leaderboard"),
  panelBattle: document.getElementById("panel-battle"),
  viewLoggedOut: document.getElementById("view-logged-out"),
  viewLoggedIn: document.getElementById("view-logged-in"),
  authModes: document.getElementById("auth-modes"),
  inputNickname: document.getElementById("input-nickname"),
  inputPin: document.getElementById("input-pin"),
  captchaQuestion: document.getElementById("captcha-question"),
  inputCaptcha: document.getElementById("input-captcha"),
  btnRefreshCaptcha: document.getElementById("btn-refresh-captcha"),
  authMsg: document.getElementById("auth-msg"),
  btnAuthGo: document.getElementById("btn-auth-go"),
  profileNickname: document.getElementById("profile-nickname"),
  btnLogout: document.getElementById("btn-logout"),
  lbList: document.getElementById("lb-list"),
  battleModes: document.getElementById("battle-modes"),
  battleCreateView: document.getElementById("battle-create-view"),
  battleJoinView: document.getElementById("battle-join-view"),
  battleCourse: document.getElementById("battle-course"),
  inputRoom: document.getElementById("input-room"),
  btnCreateRoom: document.getElementById("btn-create-room"),
  btnJoinRoom: document.getElementById("btn-join-room"),
  battleMsg: document.getElementById("battle-msg")
};

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function syncHeader() {
  if (session) {
    el.playerLabel.textContent = session.nickname;
    el.btnAccount.classList.add("logged-in");
  } else {
    el.playerLabel.textContent = "登录";
    el.btnAccount.classList.remove("logged-in");
  }
}

function showMsg(node, text, ok = false) {
  node.textContent = text;
  node.classList.toggle("ok", ok);
  node.classList.toggle("hidden", !text);
}

function renderProfileView() {
  const loggedIn = !!session;
  el.viewLoggedOut.classList.toggle("hidden", loggedIn);
  el.viewLoggedIn.classList.toggle("hidden", !loggedIn);
  if (loggedIn) {
    el.profileNickname.textContent = session.nickname;
  } else {
    el.btnAuthGo.textContent = authMode === "register" ? "注册" : "登录";
  }
}

function openModal(kind) {
  el.panelProfile.classList.toggle("hidden", kind !== "profile");
  el.panelLb.classList.toggle("hidden", kind !== "leaderboard");
  el.panelBattle.classList.toggle("hidden", kind !== "battle");
  el.modalTitle.textContent = kind === "leaderboard" ? "排行榜" : kind === "battle" ? "好友对战" : "登录";
  showMsg(el.authMsg, "");
  showMsg(el.battleMsg, "");
  if (kind === "leaderboard") loadLeaderboard();
  if (kind === "profile") {
    renderProfileView();
    if (!session) loadCaptcha();
  }
  el.modal.classList.remove("hidden");
}

async function loadCaptcha() {
  challengeId = "";
  el.captchaQuestion.textContent = "正在出题...";
  el.inputCaptcha.value = "";
  try {
    const data = await fetchAuthChallenge();
    challengeId = data.challengeId;
    el.captchaQuestion.textContent = data.question;
  } catch (err) {
    el.captchaQuestion.textContent = "出题失败，点换一题";
    showMsg(el.authMsg, err?.message || "验证题加载失败");
  }
}

async function loadLeaderboard() {
  el.lbList.innerHTML = `<div class="lb-empty">正在读取排行榜...</div>`;
  try {
    const data = await fetchLeaderboard("");
    if (!data?.ok) {
      el.lbList.innerHTML = `<div class="lb-empty">${escapeHtml(data?.error || "暂时看不到排行榜")}</div>`;
      return;
    }
    if (!data.list?.length) {
      el.lbList.innerHTML = `<div class="lb-empty">还没有人上榜</div>`;
      return;
    }
    el.lbList.innerHTML = data.list.map((row, idx) => {
      const isMe = session && session.id === row.id;
      return `
        <div class="lb-row ${isMe ? "me" : ""}">
          <div class="lb-rank">${idx + 1}</div>
          <div>
            <div class="lb-name">${escapeHtml(row.nickname)}${isMe ? "（我）" : ""}</div>
            <div class="lb-sub">${escapeHtml(row.rankName || "小玩家")}</div>
          </div>
          <div>★ ${row.totalStars}</div>
        </div>
      `;
    }).join("");
  } catch (_) {
    el.lbList.innerHTML = `<div class="lb-empty">排行榜暂时打不开</div>`;
  }
}

async function handleAuthSubmit() {
  const nickname = (el.inputNickname.value || "").trim();
  const pin = (el.inputPin.value || "").trim();
  const captcha = (el.inputCaptcha.value || "").trim();
  if (!nickname) { showMsg(el.authMsg, "先写昵称"); return; }
  if (!/^\d{4}$/.test(pin)) { showMsg(el.authMsg, "密码要 4 位数字"); return; }
  if (!/^\d{1,2}$/.test(captcha)) { showMsg(el.authMsg, "先算出验证题"); return; }

  el.btnAuthGo.disabled = true;
  showMsg(el.authMsg, "请稍等...", true);
  try {
    const res = await authPlayer({
      action: authMode,
      nickname,
      pin,
      challengeId,
      captcha
    });
    session = res.session;
    el.inputPin.value = "";
    el.inputCaptcha.value = "";
    syncHeader();
    renderProfileView();
    if (authMode === "register") {
      showMsg(el.authMsg, "注册好了", true);
    }
    if (pendingBattle) {
      pendingBattle = false;
      openModal("battle");
    }
  } catch (err) {
    showMsg(el.authMsg, err?.message || "登录失败");
    if (err.refreshChallenge !== false) loadCaptcha();
  } finally {
    el.btnAuthGo.disabled = false;
  }
}

function goBattle(code) {
  location.href = `./games/typing/?battle=${encodeURIComponent(code)}`;
}

async function createRoom() {
  showMsg(el.battleMsg, "正在创建房间...", true);
  try {
    const data = await battleRequest(session, {
      action: "create",
      courseId: Number(el.battleCourse.value) || 1,
      speedKey: "easy"
    });
    goBattle(data.code);
  } catch (err) {
    showMsg(el.battleMsg, err.message || "创建失败");
  }
}

async function joinRoom() {
  const code = (el.inputRoom.value || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(code)) {
    showMsg(el.battleMsg, "房间号是 4 位");
    return;
  }
  showMsg(el.battleMsg, "正在进入房间...", true);
  try {
    const data = await battleRequest(session, { action: "join", code });
    goBattle(data.code);
  } catch (err) {
    showMsg(el.battleMsg, err.message || "进不去这个房间");
  }
}

el.btnAccount.addEventListener("click", () => openModal("profile"));
el.btnLb.addEventListener("click", () => openModal("leaderboard"));
el.btnBattle.addEventListener("click", () => {
  if (!session) {
    pendingBattle = true;
    openModal("profile");
    showMsg(el.authMsg, "对战前先登录");
    return;
  }
  openModal("battle");
});
el.btnClose.addEventListener("click", () => el.modal.classList.add("hidden"));
el.authModes.querySelectorAll(".seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    el.authModes.querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
    btn.classList.add("active");
    authMode = btn.dataset.mode;
    showMsg(el.authMsg, "");
    renderProfileView();
  });
});
el.battleModes.querySelectorAll(".seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    el.battleModes.querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
    btn.classList.add("active");
    battleMode = btn.dataset.battle;
    el.battleCreateView.classList.toggle("hidden", battleMode !== "create");
    el.battleJoinView.classList.toggle("hidden", battleMode !== "join");
    showMsg(el.battleMsg, "");
  });
});
el.btnAuthGo.addEventListener("click", handleAuthSubmit);
el.btnRefreshCaptcha.addEventListener("click", loadCaptcha);
el.inputPin.addEventListener("keydown", (e) => { if (e.key === "Enter") handleAuthSubmit(); });
el.inputCaptcha.addEventListener("keydown", (e) => { if (e.key === "Enter") handleAuthSubmit(); });
el.btnCreateRoom.addEventListener("click", createRoom);
el.btnJoinRoom.addEventListener("click", joinRoom);
el.inputRoom.addEventListener("keydown", (e) => { if (e.key === "Enter") joinRoom(); });
el.btnLogout.addEventListener("click", () => {
  saveCloudSession(null);
  session = null;
  syncHeader();
  renderProfileView();
  loadCaptcha();
});

syncHeader();
registerArcadePWA("/sw.js");
