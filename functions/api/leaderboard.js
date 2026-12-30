// Cloudflare Pages Function: GET /api/leaderboard?gameId=typing
// 传入 gameId 返回单个游戏榜；不传则返回全站所有小游戏综合总榜

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return jsonResp({ ok: false, error: "云端数据库未绑定", list: [] }, 503);
  }

  const url = new URL(request.url);
  const gameId = String(url.searchParams.get("gameId") || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");

  try {
    if (gameId) {
      const { results } = await env.DB.prepare(
        `SELECT p.id, p.nickname, g.rank_name, g.stars, g.wins, g.best_score, g.updated_at
         FROM game_saves g
         JOIN players p ON p.id = g.player_id
         WHERE g.game_id = ?
         ORDER BY g.stars DESC, g.wins DESC, g.best_score DESC
         LIMIT 20`
      ).bind(gameId).all();

      return jsonResp({
        ok: true,
        gameId,
        list: (results || []).map((r) => ({
          id: r.id,
          nickname: r.nickname,
          rankName: r.rank_name,
          totalStars: r.stars,
          wins: r.wins,
          bestCombo: r.best_score,
          updatedAt: r.updated_at
        }))
      });
    }

    // 全站综合榜（汇总所有小游戏的星星与胜场）
    const { results } = await env.DB.prepare(
      `SELECT p.id, p.nickname,
              COALESCE(SUM(g.stars), 0) AS total_stars,
              COALESCE(SUM(g.wins), 0) AS total_wins,
              COALESCE(MAX(g.best_score), 0) AS best_score,
              COUNT(g.game_id) AS games_played,
              MAX(g.updated_at) AS updated_at
       FROM players p
       LEFT JOIN game_saves g ON g.player_id = p.id
       GROUP BY p.id
       ORDER BY total_stars DESC, total_wins DESC, best_score DESC
       LIMIT 20`
    ).all();

    return jsonResp({
      ok: true,
      gameId: "all",
      list: (results || []).map((r) => ({
        id: r.id,
        nickname: r.nickname,
        rankName: r.games_played > 1 ? `已玩 ${r.games_played} 款游戏` : "游乐场小玩家",
        totalStars: r.total_stars,
        wins: r.total_wins,
        bestCombo: r.best_score,
        updatedAt: r.updated_at
      }))
    });
  } catch (err) {
    return jsonResp({ ok: false, error: err?.message || "读取排行榜失败", list: [] }, 500);
  }
}
