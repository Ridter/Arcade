import { motion } from "motion/react";

const FREE_HINTS = 5;

export type QuizState = {
  kind: "undo" | "hint";
  q: any;
  missed: boolean;
  disabled: number[];
  msg: string;
  onPass: () => void;
  onCancel?: () => void;
};

type Props = {
  quiz: QuizState;
  game: any;
  onAnswer: (index: number) => void;
  onCancel: () => void;
};

export default function QuizModal({ quiz, game, onAnswer, onCancel }: Props) {
  return (
    <div className="mask">
      <motion.div className="card" initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        <h2>{quiz.kind === "undo" ? "答对才能悔棋" : "答对才有提示"}</h2>
        <p>
          {quiz.kind === "undo"
            ? "每悔一步棋，先随机答对一道小题目。"
            : game?.hintUses === FREE_HINTS
              ? `这一局的 ${FREE_HINTS} 次免费提示已用完，答对才能再看一步。`
              : `这一局已看过 ${game?.hintUses || 0} 次提示，再看一步要先答对。`}
        </p>
        <div className="quiz-stem-box">
          <span className="quiz-subject">{quiz.q.subject}</span>
          <p className="quiz-stem">{quiz.q.stem}</p>
        </div>
        <div className="quiz-grid">
          {quiz.q.choices.map((c: string, i: number) => (
            <button key={i} className="small-btn" disabled={quiz.disabled.includes(i)} onClick={() => onAnswer(i)}>
              {c}
            </button>
          ))}
        </div>
        {quiz.msg && <div className="msg">{quiz.msg}</div>}
        <button className="btn" onClick={onCancel}>
          {quiz.kind === "undo" ? "先不悔棋了" : "先不看了"}
        </button>
      </motion.div>
    </div>
  );
}
