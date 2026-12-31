import { Drawer } from "vaul";
import { MODE_PVP } from "../../shared/chess/game.js";
import { BOARD_THEMES } from "./board.js";
import { Palette, Volume2, VolumeX } from "lucide-react";

type Props = {
  open: boolean;
  game: any;
  sound: boolean;
  theme: string;
  onOpenChange: (open: boolean) => void;
  onNewGame: () => void;
  onCycleDifficulty: () => void;
  onSwitchSide: () => void;
  onSwitchMode: () => void;
  onSelectTheme: (id: string) => void;
  onToggleSound: () => void;
  onRecords: () => void;
  onSettings: () => void;
  onResign: () => void;
  onLobby: () => void;
};

export default function GameMenu({
  open,
  game,
  sound,
  theme,
  onOpenChange,
  onNewGame,
  onCycleDifficulty,
  onSwitchSide,
  onSwitchMode,
  onSelectTheme,
  onToggleSound,
  onRecords,
  onSettings,
  onResign,
  onLobby
}: Props) {
  if (!game) return null;
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="drawer-overlay" />
        <Drawer.Content className="drawer-content">
          <div className="drawer-handle" aria-hidden="true" />
          <div className="drawer-inner">
            <Drawer.Title className="drawer-title">游戏菜单</Drawer.Title>
            <div className="theme-strip">
              <span className="theme-label"><Palette size={14} /> 棋盘皮肤</span>
              <div className="theme-swatches">
                {Object.values(BOARD_THEMES).map((t) => (
                  <button
                    key={t.id}
                    className={`theme-swatch ${theme === t.id ? "active" : ""}`}
                    onClick={() => onSelectTheme(t.id)}
                    title={t.name}
                  >
                    <span className="swatch-dot" style={{ background: `linear-gradient(135deg, ${t.light[0]} 50%, ${t.dark[0]} 50%)` }} />
                    <span>{t.name}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="menu-grid">
              {!game.isOnline() && <button className="btn" onClick={onNewGame}>新对局</button>}
              {game.isAi() && <button className="btn" onClick={onCycleDifficulty}>难度：{game.difficulty.label}</button>}
              {game.isAi() && <button className="btn" onClick={onSwitchSide}>执子：{game.playerColor > 0 ? "白方" : "黑方"}</button>}
              {!game.isOnline() && <button className="btn" onClick={onSwitchMode}>{game.mode === MODE_PVP ? "切换人机" : "双人同屏"}</button>}
              <button className="btn icon-row" onClick={onToggleSound}>
                {sound ? <Volume2 size={15} /> : <VolumeX size={15} />}
                音效：{sound ? "开" : "关"}
              </button>
              <button className="btn" onClick={onRecords}>对局记录</button>
              <button className="btn" onClick={onSettings}>棋盘设置</button>
              {!game.isOver() && <button className="btn danger" onClick={onResign}>认输</button>}
            </div>
            <div className="drawer-foot">
              <button className="btn primary" onClick={() => onOpenChange(false)}>继续游戏</button>
              <button className="btn" onClick={onLobby}>返回大厅</button>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
