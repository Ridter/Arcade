import { Game } from "../../shared/chess/game.js";

type Props = {
  records: any[];
  onBack: () => void;
  onDelete: (index: number) => void;
};

export default function RecordsPage({ records, onBack, onDelete }: Props) {
  return (
    <div className="page">
      <header className="topbar">
        <div className="brand"><span className="logo-mark" aria-hidden="true"></span><strong>对局记录</strong></div>
        <button className="chip" onClick={onBack}>返回</button>
      </header>
      <div className="home-wrap" style={{ justifyContent: "flex-start" }}>
        {records.length ? records.map((item, i) => {
          const g = Game.fromJson(item);
          const label = g ? `${g.dateText()} · ${g.isAi() ? g.difficulty.label : g.isOnline() ? "在线" : "双人"} · ${g.result}` : "损坏的记录";
          return (
            <div className="record" key={i}>
              <span>{label}</span>
              <button onClick={() => onDelete(i)}>删除</button>
            </div>
          );
        }) : <p className="sub">还没有完成的对局</p>}
      </div>
    </div>
  );
}
