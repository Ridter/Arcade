import { BOARD_THEMES } from "./board.js";

type Prefs = {
  sound: boolean;
  hints: boolean;
  moveMarks: boolean;
  coords: boolean;
  eval: boolean;
  theme: string;
  lastDifficulty: string;
  lastSide: string;
};

type Props = {
  prefs: Prefs;
  onBack: () => void;
  onToggle: (key: keyof Prefs, value: boolean) => void;
  onTheme: (id: string) => void;
};

export default function SettingsPage({ prefs, onBack, onToggle, onTheme }: Props) {
  const row = (key: keyof Prefs, label: string) => (
    <label className="setting">
      <span>{label}</span>
      <input type="checkbox" checked={!!prefs[key]} onChange={(e) => onToggle(key, e.target.checked)} />
    </label>
  );
  return (
    <div className="page">
      <header className="topbar">
        <div className="brand"><span className="logo-mark" aria-hidden="true"></span><strong>设置</strong></div>
        <button className="chip" onClick={onBack}>返回</button>
      </header>
      <div className="home-wrap" style={{ justifyContent: "flex-start", width: "min(380px,100%)", margin: "0 auto" }}>
        <div className="setting" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
          <span>棋盘皮肤</span>
          <div className="theme-swatches">
            {Object.values(BOARD_THEMES).map((t) => (
              <button
                key={t.id}
                className={`theme-swatch ${prefs.theme === t.id ? "active" : ""}`}
                onClick={() => onTheme(t.id)}
              >
                <span className="swatch-dot" style={{ background: `linear-gradient(135deg, ${t.light[0]} 50%, ${t.dark[0]} 50%)` }} />
                <span>{t.name}</span>
              </button>
            ))}
          </div>
        </div>
        {row("sound", "音效")}
        {row("hints", "提示按钮")}
        {row("moveMarks", "走法提示")}
        {row("coords", "棋盘坐标")}
        {row("eval", "局势评估条")}
      </div>
    </div>
  );
}
