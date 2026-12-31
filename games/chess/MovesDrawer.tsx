import { Drawer } from "vaul";

type Props = {
  open: boolean;
  game: any;
  onOpenChange: (open: boolean) => void;
  onDownload: (name: string, text: string) => void;
};

export default function MovesDrawer({ open, game, onOpenChange, onDownload }: Props) {
  if (!game) return null;
  const rows = Array.from({ length: Math.ceil(game.history.length / 2) });
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="drawer-overlay" />
        <Drawer.Content className="drawer-content">
          <div className="drawer-handle" aria-hidden="true" />
          <div className="drawer-inner">
            <Drawer.Title className="drawer-title">
              棋谱 {game.history.length ? `· ${game.history.length} 步` : ""}
            </Drawer.Title>
            <div className="moves-sheet-list">
              {!rows.length ? (
                <p className="moves-empty">还没有走棋</p>
              ) : (
                rows.map((_, i) => (
                  <div className="move-row" key={i}>
                    <span className="move-no">{i + 1}.</span>
                    <span className="move-ply">{game.history[i * 2]?.san || ""}</span>
                    <span className="move-ply">{game.history[i * 2 + 1]?.san || ""}</span>
                  </div>
                ))
              )}
            </div>
            <div className="menu-grid">
              <button className="btn" onClick={() => onDownload("chess.txt", game.toReadableText())}>下载 TXT</button>
              <button className="btn" onClick={() => onDownload("chess.pgn", game.toPgn())}>下载 PGN</button>
            </div>
            <button className="btn primary" onClick={() => onOpenChange(false)}>关闭</button>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
