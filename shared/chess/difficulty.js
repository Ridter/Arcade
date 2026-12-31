export const DIFFICULTY = {
  EASY: { name: "EASY", label: "新手", emoji: "🌱", desc: "随手走棋，适合刚入门", depth: 1, noise: 150 },
  CASUAL: { name: "CASUAL", label: "入门", emoji: "🙂", desc: "会吃子，偶尔犯错", depth: 2, noise: 45 },
  MEDIUM: { name: "MEDIUM", label: "中等", emoji: "😎", desc: "稳健计算三步", depth: 3, noise: 0 },
  HARD: { name: "HARD", label: "大师", emoji: "🔥", desc: "深度思考，毫不手软", depth: 4, noise: 0 }
};

export const DIFFICULTY_LIST = [DIFFICULTY.EASY, DIFFICULTY.CASUAL, DIFFICULTY.MEDIUM, DIFFICULTY.HARD];

export function difficultyOf(name) {
  return DIFFICULTY[name] || DIFFICULTY.MEDIUM;
}
