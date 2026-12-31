import { motion } from "motion/react";
import { ArrowLeft, Crown, Keyboard } from "lucide-react";

type Props = {
  isPhone: boolean;
  onContinueWithKeyboard: () => void;
};

export default function TouchGate({ isPhone, onContinueWithKeyboard }: Props) {
  return (
    <div className="touch-gate">
      <motion.div
        className="touch-gate-card"
        initial={{ scale: 0.94, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 24 }}
      >
        <div className="touch-gate-icon" aria-hidden="true">
          <Keyboard size={42} strokeWidth={2.4} />
        </div>
        <h2>键盘大追捕需要实体键盘</h2>
        <p>
          {isPhone
            ? "这是练双手盲打和指法的小游戏，在手机触屏上没法练指法，换成电脑玩最顺手。"
            : "平板如果接了蓝牙或妙控键盘可以直接玩；纯触屏的话，先去下国际象棋吧。"}
        </p>
        <div className="touch-gate-actions">
          <a className="action-btn primary touch-link" href="../chess/">
            <Crown size={18} />
            去玩国际象棋
          </a>
          <a className="action-btn secondary touch-link" href="../../">
            <ArrowLeft size={18} />
            返回大厅
          </a>
        </div>
        {!isPhone && (
          <button className="touch-gate-bypass" onClick={onContinueWithKeyboard}>
            我已连接外接键盘，继续进入
          </button>
        )}
      </motion.div>
    </div>
  );
}
