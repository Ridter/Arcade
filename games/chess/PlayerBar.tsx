import { pieceDataUrl } from "./pieces.js";

const PIECE_NAMES = ["", "兵", "马", "象", "车", "后", "王"];

export default function PlayerBar({ game, color, id }: { game: any; color: number; id: string }) {
  if (!game) return <div className="player-bar" id={id} />;
  const isAiSide = game.isAi() && color !== game.playerColor;
  const name = game.colorName(color);
  const sub = game.isAi()
    ? (isAiSide ? `${game.difficulty.emoji} ${game.difficulty.label}` : (color > 0 ? "执白 · 先手" : "执黑 · 后手"))
    : (color > 0 ? "执白 · 先手" : "执黑 · 后手");
  const bal = game.materialBalance() * color;
  return (
    <div className={`player-bar ${!game.isOver() && game.e.turn === color ? "active" : ""}`} id={id}>
      <div className="avatar"><img src={pieceDataUrl(color > 0 ? 6 : -6)} alt={color > 0 ? "白方" : "黑方"} /></div>
      <div className="pmeta">
        <div className="pname-row">
          <span className="pname">{name}</span>
          {bal > 0 ? <span className="pbal">+{Math.round(bal / 100)}</span> : null}
        </div>
        <div className="psub">{sub}</div>
      </div>
      <div className="caps">
        {game.capturedBy(color).map((v: number, i: number) => (
          <img key={`${v}-${i}`} src={pieceDataUrl(v * -color)} alt={PIECE_NAMES[v] || ""} />
        ))}
      </div>
    </div>
  );
}
