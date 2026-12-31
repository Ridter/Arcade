import { useMemo, useState } from "react";
import { ArrowLeft, Play, Trash2 } from "lucide-react";
import { Game } from "../../shared/chess/game.js";

type Props = {
  records: any[];
  onBack: () => void;
  onReplay: (record: any) => void;
  onDelete: (index: number) => void;
  onClearAll: () => void;
};

function formatDateTime(ts: number) {
  const d = new Date(ts || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}.${m}.${day} ${hh}:${mm}`;
}

export default function RecordsPage({ records, onBack, onReplay, onDelete, onClearAll }: Props) {
  const [confirmClear, setConfirmClear] = useState(false);

  const parsed = useMemo(
    () => records.map((raw, index) => ({ raw, index, game: Game.fromJson(raw) })),
    [records]
  );

  const summary = useMemo(() => {
    let aiGames = 0;
    let aiWins = 0;
    for (const item of parsed) {
      if (item.game?.isAi()) {
        aiGames += 1;
        if (item.game.winner === item.game.playerColor) aiWins += 1;
      }
    }
    return { total: parsed.length, aiGames, aiWins };
  }, [parsed]);

  return (
    <div className="page">
      <header className="topbar">
        <button className="chip icon-chip" onClick={onBack}><ArrowLeft size={15} /><span>返回</span></button>
        <div className="top-center">
          <div className="brand"><span className="logo-mark" aria-hidden="true"></span><strong>对局记录</strong></div>
        </div>
        <div className="top-right">
          {records.length > 0 && (
            confirmClear ? (
              <button
                className="chip danger-chip"
                onClick={() => {
                  setConfirmClear(false);
                  onClearAll();
                }}
              >
                确认清空
              </button>
            ) : (
              <button className="chip icon-chip" onClick={() => setConfirmClear(true)}>
                <Trash2 size={14} /><span>清空</span>
              </button>
            )
          )}
        </div>
      </header>

      <div className="home-wrap" style={{ justifyContent: "flex-start" }}>
        {summary.total > 0 && (
          <div className="records-summary">
            <span>共 {summary.total} 局{summary.aiGames > 0 ? ` · 人机胜 ${summary.aiWins} / ${summary.aiGames}` : ""}</span>
            <span>点击任意一局可复盘重放</span>
          </div>
        )}

        {parsed.length ? parsed.map(({ raw, index, game: g }) => {
          if (!g) {
            return (
              <div className="record" key={index}>
                <span>损坏的记录</span>
                <button className="record-del" onClick={() => onDelete(index)}>删除</button>
              </div>
            );
          }

          let badge = "和棋";
          let badgeClass = "draw";
          if (g.winner !== 0) {
            if (g.isAi() || g.isOnline()) {
              const won = g.winner === g.playerColor;
              badge = won ? "胜" : "负";
              badgeClass = won ? "win" : "lose";
            } else {
              badge = g.winner > 0 ? "白胜" : "黑胜";
              badgeClass = g.winner > 0 ? "win" : "dark";
            }
          }

          const title = g.isAi()
            ? `人机 · ${g.difficulty.label} · ${g.playerColor > 0 ? "执白" : "执黑"}`
            : g.isOnline()
              ? `在线 · ${g.colorName(1)} vs ${g.colorName(-1)}`
              : "双人同屏";

          const rounds = Math.ceil(g.history.length / 2);
          const desc = `${formatDateTime(g.startedAt)} · ${rounds} 回合${g.endReason() ? ` · ${g.endReason()}` : ""}`;

          return (
            <div
              className="record record-item"
              key={`${g.startedAt}-${index}`}
              role="button"
              tabIndex={0}
              onClick={() => onReplay(raw)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onReplay(raw);
                }
              }}
            >
              <span className={`record-badge ${badgeClass}`}>{badge}</span>
              <div className="record-main">
                <div className="record-title">{title}</div>
                <div className="record-desc">{desc}</div>
              </div>
              <div className="record-actions">
                <button
                  type="button"
                  className="record-replay"
                  onClick={(e) => {
                    e.stopPropagation();
                    onReplay(raw);
                  }}
                >
                  <Play size={13} /><span>复盘</span>
                </button>
                <button
                  type="button"
                  className="record-del"
                  aria-label="删除这局记录"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(index);
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          );
        }) : (
          <div className="records-empty">
            <div className="records-empty-icon">♞</div>
            <p className="sub">还没有完成的对局</p>
            <p className="sub">下完一局后会自动保存在这里，可以随时重放复盘</p>
          </div>
        )}
      </div>
    </div>
  );
}
