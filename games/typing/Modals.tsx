import { useRef, useState } from "react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { X } from "lucide-react";
import { sparkleFromElement } from "../../shared/fx/celebrate.js";
import type { useAuthForm } from "../../src/shared/useAuthForm";
import { BADGES, SHOP_ITEMS } from "./data.js";
import { isItemReqMet } from "./save.js";

type ModalProps = {
  modal: "shop" | "quest" | "account" | "record";
  view: any;
  engine: any;
  shopTab: string;
  setShopTab: (t: string) => void;
  accountTab: "profile" | "leaderboard";
  setAccountTab: (t: "profile" | "leaderboard") => void;
  auth: ReturnType<typeof useAuthForm>;
  lb: any[] | null;
  lbError: string;
  submitAuth: () => void;
  loadBoard: () => void;
  onClose: () => void;
};

export default function TypingModals(props: ModalProps) {
  const { modal, view, engine, onClose } = props;
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  if (modal === "shop") {
    return (
      <div className="modal-mask" onClick={onClose}>
        <motion.div
          className="shop-card"
          initial={{ scale: 0.94, opacity: 0, y: 8 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="record-head">
            <div className="shop-title-wrap">
              <h3>商店</h3>
              <span className="shop-coin-pill">金币 <strong>{view.coins}</strong></span>
            </div>
            <button className="close-x" onClick={onClose} aria-label="关闭"><X size={18} /></button>
          </div>
          <div className="shop-tabs">
            {[["hat", "帽子"], ["car", "车子"], ["pet", "宠物"]].map(([id, label]) => (
              <button key={id} className={`seg-btn ${props.shopTab === id ? "active" : ""}`} onClick={() => props.setShopTab(id)}>{label}</button>
            ))}
          </div>
          <div className="shop-grid">
            {SHOP_ITEMS.filter((it) => it.cat === props.shopTab).map((it) => {
              const owned = view.save.unlockedItems.includes(it.id);
              const equipped = view.save.equipped[it.cat] === it.id;
              const reqMet = isItemReqMet(view.save, it);
              const canBuy = !owned && reqMet && view.coins >= it.price;
              const cls = equipped ? "using" : owned ? "equip" : (!reqMet || !canBuy) ? "locked" : "";
              const text = equipped ? "穿戴中" : owned ? "立即穿戴" : `${it.price} 金币`;
              return (
                <div className={`shop-item ${equipped ? "equipped" : ""}`} key={it.id}>
                  <div className="shop-item-info">
                    <div className="shop-item-name">{it.name}</div>
                    <div className="shop-item-desc">{it.desc}</div>
                    {!owned && it.req && <div className={`shop-item-req ${reqMet ? "met" : ""}`}>{reqMet ? "✓ " : ""}{it.req.label}</div>}
                  </div>
                  <button
                    className={`shop-buy-btn ${cls}`}
                    onClick={(e) => {
                      const res = engine?.buyOrEquip(it);
                      if (res === "bought") sparkleFromElement(e.currentTarget);
                    }}
                  >
                    {text}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="record-foot"><button className="action-btn primary" onClick={onClose}>完成</button></div>
        </motion.div>
      </div>
    );
  }

  if (modal === "quest") {
    return (
      <div className="modal-mask" onClick={onClose}>
        <motion.div
          className="record-card"
          initial={{ scale: 0.94, opacity: 0, y: 8 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="record-head">
            <div className="shop-title-wrap"><h3>任务</h3><span className="shop-coin-pill">今天</span></div>
            <button className="close-x" onClick={onClose} aria-label="关闭"><X size={18} /></button>
          </div>
          <div className="quest-list">
            {view.save.dailyQuests.items.map((q: any) => {
              const pct = Math.min(100, Math.round(((q.prog || 0) / q.target) * 100));
              return (
                <div className={`quest-item ${q.done ? "done" : ""}`} key={q.id}>
                  <div className="quest-top">
                    <span className="quest-title">{q.done ? "★ " : ""}{q.title}</span>
                    <span className="quest-reward">{q.done ? "已领 +" : "+"}{q.reward} 金币</span>
                  </div>
                  <div className="quest-bar-wrap">
                    <div className="quest-bar"><div className="quest-bar-fill" style={{ width: `${pct}%` }}></div></div>
                    <span className="quest-prog-txt">{Math.min(q.prog || 0, q.target)} / {q.target}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="record-foot"><button className="action-btn primary" onClick={onClose}>去玩</button></div>
        </motion.div>
      </div>
    );
  }

  if (modal === "account") {
    return (
      <div className="modal-mask" onClick={onClose}>
        <motion.div
          className="shop-card"
          initial={{ scale: 0.94, opacity: 0, y: 8 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="record-head">
            <h3>账号</h3>
            <button className="close-x" onClick={onClose} aria-label="关闭"><X size={18} /></button>
          </div>
          <div className="shop-tabs">
            <button className={`seg-btn ${props.accountTab === "profile" ? "active" : ""}`} onClick={() => props.setAccountTab("profile")}>账号</button>
            <button className={`seg-btn ${props.accountTab === "leaderboard" ? "active" : ""}`} onClick={() => { props.setAccountTab("leaderboard"); props.loadBoard(); }}>排行榜</button>
          </div>
          {props.accountTab === "profile" ? (
            view.cloudSession ? (
              <div className="account-panel">
                <div className="cloud-profile-card">
                  <div>
                    <div className="cloud-name">{view.cloudSession.nickname}</div>
                    <div className="cloud-sub">{view.cloudSyncStatus}</div>
                  </div>
                  <span className="badge-tag">{view.rankName}</span>
                </div>
                <div className="cloud-actions">
                  <button className="action-btn go" onClick={() => engine?.syncNow()}>同步</button>
                  <button className="action-btn secondary" onClick={() => { engine?.logout(); props.auth.setPrompt("", false); props.auth.loadCaptcha(); }}>退出</button>
                </div>
              </div>
            ) : (
              <div className="account-panel">
                <div className="auth-mode-row">
                  <button className={`seg-btn ${props.auth.authMode === "login" ? "active" : ""}`} onClick={() => props.auth.switchMode("login")}>登录</button>
                  <button className={`seg-btn ${props.auth.authMode === "register" ? "active" : ""}`} onClick={() => props.auth.switchMode("register")}>注册</button>
                </div>
                <div className="auth-form">
                  <label className="auth-field"><span>昵称</span><input value={props.auth.nickname} maxLength={16} onChange={(e) => props.auth.setNickname(e.target.value)} placeholder="比如 乐乐" /></label>
                  <label className="auth-field"><span>密码</span><input type="password" value={props.auth.pin} maxLength={6} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => props.auth.setPin(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") props.submitAuth(); }} placeholder="6 位字母或数字" /></label>
                  <label className="auth-field">
                    <span>验证题</span>
                    <div className="captcha-row"><strong>{props.auth.question}</strong><button type="button" className="tbtn" onClick={props.auth.loadCaptcha}>换一题</button></div>
                    <input value={props.auth.captcha} maxLength={2} inputMode="numeric" onChange={(e) => props.auth.setCaptcha(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") props.submitAuth(); }} placeholder="写出答案" />
                  </label>
                  {props.auth.authMsg && <div className={`auth-msg ${props.auth.authOk ? "ok" : ""}`}>{props.auth.authMsg}</div>}
                  <button className="action-btn primary" disabled={props.auth.authBusy} onClick={props.submitAuth}>{props.auth.authMode === "register" ? "注册" : "登录"}</button>
                </div>
              </div>
            )
          ) : (
            <div className="account-panel">
              <div className="lb-head"><button className="tbtn" onClick={props.loadBoard}>刷新</button></div>
              <div className="lb-list">
                {props.lb ? props.lb.map((row, idx) => (
                  <div className={`lb-row ${view.cloudSession?.id === row.id ? "me" : ""}`} key={row.id}>
                    <div className="lb-rank">{idx + 1}</div>
                    <div>
                      <div className="lb-name">{row.nickname}{view.cloudSession?.id === row.id ? "（我）" : ""}</div>
                      <div className="lb-sub">{row.rankName || "见习小警官"}</div>
                    </div>
                    <div className="lb-stats"><span className="star-val">★ {row.totalStars}</span><span>破案 {row.wins}</span><span>连击 {row.bestCombo}</span></div>
                  </div>
                )) : <div className="lb-empty">{props.lbError}</div>}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="modal-mask" onClick={onClose}>
      <motion.div
        className="record-card"
        initial={{ scale: 0.94, opacity: 0, y: 8 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="record-head">
          <h3>记录</h3>
          <button className="close-x" onClick={onClose} aria-label="关闭"><X size={18} /></button>
        </div>
        <div className="record-nums">
          <div className="rn-box"><span>等级</span><strong>{view.rankName}</strong></div>
          <div className="rn-box"><span>胜场</span><strong>{view.save.wins}</strong></div>
          <div className="rn-box"><span>最高连击</span><strong>{view.save.bestCombo}</strong></div>
        </div>
        <div className="record-sec">
          <h4>勋章</h4>
          <div className="badge-grid">
            {BADGES.map((b) => {
              const ok = view.save.badges.includes(b.id);
              return <div className={`badge-chip ${ok ? "unlocked" : ""}`} title={b.desc} key={b.id}>{ok ? "★ " : ""}{b.name}</div>;
            })}
          </div>
        </div>
        <div className="record-sec">
          <h4>易错键</h4>
          <div className="weak-list">
            {Object.entries(view.save.mistakes || {}).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 8).map(([k, n]) => (
              <span className="weak-tag" key={k}>{k === " " ? "空格" : k} ×{String(n)}</span>
            ))}
            {!Object.keys(view.save.mistakes || {}).length && "还没有按错记录，很稳！"}
          </div>
        </div>
        <div className="save-box">
          <span className={`save-status ${view.cloudSession ? "file-sync" : ""}`}>{view.cloudSession ? view.cloudSession.nickname : "本地存档"}</span>
          <div className="save-btns">
            <button className="tbtn" onClick={() => engine?.exportSave()}>导出存档</button>
            <button className="tbtn" onClick={() => fileRef.current?.click()}>导入存档</button>
            <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                engine?.importSave(file)
                  .then(() => toast.success("存档已导入"))
                  .catch((err: any) => toast.error(err.message || "读取存档失败"));
              }
              e.target.value = "";
            }} />
          </div>
        </div>
        <div className="record-foot">
          {confirmClear ? (
            <div style={{ display: "flex", gap: 6 }}>
              <button className="tbtn" onClick={() => setConfirmClear(false)}>取消</button>
              <button className="action-btn secondary" onClick={() => { engine?.clearSave(); setConfirmClear(false); toast("记录已清空"); }}>确认清空</button>
            </div>
          ) : (
            <button className="tbtn" onClick={() => setConfirmClear(true)}>清空记录</button>
          )}
          <button className="action-btn primary" onClick={onClose}>关闭</button>
        </div>
      </motion.div>
    </div>
  );
}
