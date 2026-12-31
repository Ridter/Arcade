import { KB_ROWS } from "./data.js";

function Hand({ side, active }: { side: "left" | "right"; active: string[] }) {
  const finger = (id: string, className: string, extra?: object) => (
    <rect className={`h-finger ${className} ${active.includes(id) ? "active-hf" : ""}`} {...extra} />
  );
  return (
    <div className="hand-panel" aria-hidden="true">
      <svg className="hand-svg" viewBox="0 0 160 115">
        {side === "left" ? (
          <>
            <rect x="34" y="54" width="88" height="48" rx="20" className="h-palm" />
            {finger("lp", "hf-lp", { x: 22, y: 26, width: 20, height: 48, rx: 10 })}
            {finger("lr", "hf-lr", { x: 46, y: 12, width: 20, height: 54, rx: 10 })}
            {finger("lm", "hf-lm", { x: 70, y: 6, width: 20, height: 58, rx: 10 })}
            {finger("li", "hf-li", { x: 94, y: 14, width: 20, height: 52, rx: 10 })}
            {finger("th", "hf-th", { x: 118, y: 48, width: 20, height: 42, rx: 10, transform: "rotate(24 128 69)" })}
          </>
        ) : (
          <>
            <rect x="38" y="54" width="88" height="48" rx="20" className="h-palm" />
            {finger("th", "hf-th", { x: 22, y: 48, width: 20, height: 42, rx: 10, transform: "rotate(-24 32 69)" })}
            {finger("ri", "hf-ri", { x: 46, y: 14, width: 20, height: 52, rx: 10 })}
            {finger("rm", "hf-rm", { x: 70, y: 6, width: 20, height: 58, rx: 10 })}
            {finger("rr", "hf-rr", { x: 94, y: 12, width: 20, height: 54, rx: 10 })}
            {finger("rp", "hf-rp", { x: 118, y: 26, width: 20, height: 48, rx: 10 })}
          </>
        )}
      </svg>
      <span className="hand-title">{side === "left" ? "左手" : "右手"}</span>
    </div>
  );
}

type Props = {
  hintsOn: boolean;
  focusCodes: string[] | null;
  targetCode: string;
  shiftCode: string;
  activeFingers: string[];
  flash: { code: string; cls: string } | null;
};

export default function KeyboardView({ hintsOn, focusCodes, targetCode, shiftCode, activeFingers, flash }: Props) {
  return (
    <section className={`keyboard-board ${hintsOn ? "hints-on" : ""}`}>
      <div className="kb-layout">
        <Hand side="left" active={activeFingers} />
        <div className="kb-frame">
          {KB_ROWS.map((row, ri) => (
            <div className="kb-row" key={ri}>
              {row.map((k) => {
                const dimmed = focusCodes ? !focusCodes.includes(k.code) : false;
                const flashCls = flash?.code === k.code ? flash.cls : "";
                return (
                  <div
                    key={k.code}
                    className={`kb-key ${k.cls || ""} ${k.bump ? "bump" : ""} ${dimmed ? "dimmed" : ""} ${targetCode === k.code ? "target" : ""} ${shiftCode === k.code ? "target-shift" : ""} ${flashCls}`.trim()}
                  >
                    {k.shift ? <><span className="sub">{k.shift}</span><span>{k.label}</span></> : k.label}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <Hand side="right" active={activeFingers} />
      </div>
      <div className="kb-footer">
        <span className="legend"><i className="lg pinky"></i>小指</span>
        <span className="legend"><i className="lg ring"></i>无名指</span>
        <span className="legend"><i className="lg middle"></i>中指</span>
        <span className="legend"><i className="lg index"></i>食指</span>
        <span className="legend"><i className="lg thumb"></i>拇指</span>
      </div>
    </section>
  );
}
