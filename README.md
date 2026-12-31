# Kid Arcade

用 AI 给孩子做的小游戏，顺便也给他的朋友们一起玩。

孩子到了开始接触电脑的年纪，我想做几个干净简单的网页小游戏：打开就能玩，能顺手练点东西，也能叫上小伙伴开个房间一起比一比。

现在里面有「键盘大追捕」和「国际象棋」。打字从基准键开始，一路练到单词、句子、数字和符号。国际象棋可以人机对战、两人同屏，也可以开房间在线对弈。后面等他有了新想法，或者需要练别的，再慢慢往里加。

希望这些小游戏能陪他玩得开心，顺便把键盘摸熟，也留下一份他小时候一起折腾过的记忆。如果你也想给自家孩子改一版，直接拿去用就行。

## 游戏

- `/games/typing/`：键盘大追捕（打字追捕，支持单人闯关和好友对战）
- `/games/chess/`：国际象棋（人机、双人同屏、在线对局）

新游戏放到 `games/<英文名>/`，在首页加上入口就行。

## 本地运行

只看页面：

```bash
npm install
npm run dev
```

打开 http://localhost:5173

带登录、排行榜和好友对战：

```bash
npm install
npm run db:reset:local
npm run preview:cf
```

打开 http://localhost:8788

本地预览可以先保留 `wrangler.toml` 里的占位 `database_id`。正式部署时，在 Cloudflare Pages 控制台绑定自己的 D1，变量名用 `DB`。公开仓库里不要写真实数据库 ID。

## 目录

- `index.html`、`src/lobby/`、`lobby.css`：大厅
- `games/typing/`：键盘大追捕
- `games/chess/`：国际象棋
- `shared/chess/`：棋规、人机和提示题库
- `shared/`：登录状态、接口、音效、分享和庆祝特效
- `functions/api/`：Cloudflare Pages 接口
- `schema.sql`：D1 表结构

象棋悔棋和提示用的题目存在 D1 的 `quiz_questions` 表。系统会自动从公开的小学蒙学诗文里提取题目，并补上适合小学生的数学、英语和常识题，大约每 12 小时更新一次。好友对战可以复制分享链接，对方打开就能进房间。

## 许可

MIT
