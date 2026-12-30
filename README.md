# Kid Arcade

用 AI 给孩子做的小游戏，顺便也给他的朋友们一起玩。

孩子到了开始接触电脑的年纪，我想做几个干净简单的网页小游戏：打开就能玩，能顺手练点东西，也能叫上小伙伴开个房间一起比一比。

现在里面先放了第一个游戏「键盘大追捕」，从基准键开始，一路练到单词、句子、数字和符号。后面等他有了新想法，或者需要练别的，再慢慢往里加。

希望这些小游戏能陪他玩得开心，顺便把键盘摸熟，也留下一份他小时候一起折腾过的记忆。如果你也想给自家孩子改一版，直接拿去用就行。

## 游戏

- `/games/typing/`：键盘大追捕（打字追捕，支持单人闯关和好友对战）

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

- `index.html`、`lobby.js`、`lobby.css`：大厅
- `games/typing/`：键盘大追捕
- `shared/`：登录状态和接口
- `functions/api/`：Cloudflare Pages 接口
- `schema.sql`：D1 表结构

## 许可

MIT
