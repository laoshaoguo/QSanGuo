const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400",
};
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { ...cors, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
const fail = (message, status = 400) => json({ error: message }, status);
const validDate = value => { if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false; const day = new Date(value + "T00:00:00Z"); return !Number.isNaN(day.valueOf()) && day.toISOString().slice(0, 10) === value; };
const validPlayer = value => typeof value === "string" && /^[a-f0-9-]{20,64}$/i.test(value);
const cleanName = value => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 12) : "";

function currentWeek(now = Date.now()) {
  const today = new Date(now + 8 * 3600000);
  const monday = new Date(today);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  return [monday.toISOString().slice(0, 10), today.toISOString().slice(0, 10)];
}

const bestCampaigns = `WITH scores AS (
  SELECT * FROM campaign_ranks UNION ALL SELECT * FROM expedition_ranks
), best AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY highest_level DESC, stars_total DESC, campaign_score DESC, updated_at) AS slot FROM scores
) SELECT name, highest_level, stars_total, campaign_score, clears, updated_at FROM best WHERE slot=1
ORDER BY highest_level DESC, stars_total DESC, campaign_score DESC, updated_at ASC LIMIT 50`;
let campaignReady;
function prepareCampaign(db) {
  if (!campaignReady) campaignReady=db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS expedition_ranks (player_id TEXT PRIMARY KEY,name TEXT NOT NULL,highest_level INTEGER NOT NULL,stars_total INTEGER NOT NULL,campaign_score INTEGER NOT NULL,clears INTEGER NOT NULL,updated_at TEXT NOT NULL)")
  ]).catch(error=>{campaignReady=null;throw error;});
  return campaignReady;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") return json({ ok: true, service: "mengjiang-leaderboard-v24" });
    if (!url.pathname.startsWith("/api/")) return fail("Not found", 404);
    if (!env.DB) return fail("排行榜数据库暂不可用", 503);

    try {
      if (url.pathname === "/api/leaderboard" && request.method === "GET") {
        const mode = url.searchParams.get("mode") || "campaign";
        if (mode === "campaign") {
          await prepareCampaign(env.DB);
          const { results } = await env.DB.prepare(bestCampaigns).all();
          return json({ mode, entries: results || [] });
        }
        if (mode === "daily") {
          const date = url.searchParams.get("date");
          if (!validDate(date)) return fail("日期无效");
          const { results } = await env.DB.prepare("SELECT name, score, hp, kills, seconds, updated_at FROM daily_ranks WHERE challenge_date = ? ORDER BY score DESC, seconds ASC, updated_at ASC LIMIT 50").bind(date).all();
          return json({ mode, date, entries: results || [] });
        }
        if (mode === "weekly") {
          const previous = url.searchParams.get("period") === "previous";
          const now = Date.now();
          const [week, currentDay] = currentWeek(previous ? now - 7 * 86400000 : now);
          const today = previous ? new Date(Date.parse(week) + 6 * 86400000).toISOString().slice(0,10) : currentDay;
          const playerId = url.searchParams.get("playerId");
          const { results } = await env.DB.prepare(`
            WITH daily AS (
              SELECT *, ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY challenge_date DESC) AS recent
              FROM daily_ranks WHERE challenge_date BETWEEN ? AND ?
            ), totals AS (
              SELECT player_id, MAX(CASE WHEN recent = 1 THEN name END) AS name,
                SUM(score) AS score, COUNT(*) AS days, SUM(seconds) AS seconds
              FROM daily GROUP BY player_id
            ), ranks AS (
              SELECT *, ROW_NUMBER() OVER (ORDER BY score DESC, seconds ASC, player_id ASC) AS rank,
                LAG(score) OVER (ORDER BY score DESC, seconds ASC, player_id ASC) AS ahead
              FROM totals
            )
            SELECT name, score, days, rank, ahead, player_id = ? AS mine
            FROM ranks WHERE rank <= 100 OR player_id = ? ORDER BY rank`)
            .bind(week, today, validPlayer(playerId) ? playerId : "", validPlayer(playerId) ? playerId : "").all();
          const personal = (results || []).find(row => row.mine);
          const entries = (results || []).filter(row => row.rank <= 100)
            .map(({ name, score, days, rank }) => ({ name, score, days, rank }));
          return json({ mode, week, end: today, closed: previous, entries, personal: personal ? {
            rank: personal.rank, score: personal.score,
            gap: personal.ahead == null ? null : personal.ahead - personal.score,
          } : null });
        }
        return fail("排行榜类型无效");
      }

      if (url.pathname === "/api/progress" && request.method === "POST") {
        const body = await request.json().catch(() => null);
        const playerId = body?.playerId, name = cleanName(body?.name);
        const level = Number(body?.level), starsTotal = Number(body?.starsTotal), hp = Number(body?.hp), kills = Number(body?.kills), seconds = Number(body?.seconds), clears = Number(body?.clears);
        if (!validPlayer(playerId) || !name || !Number.isInteger(level) || level < 1 || level > 12 || !Number.isInteger(starsTotal) || starsTotal < 1 || starsTotal > 36 || !Number.isInteger(hp) || hp < 0 || hp > 20 || !Number.isInteger(kills) || kills < 0 || kills > 999 || !Number.isInteger(seconds) || seconds < 0 || seconds > 86400 || !Number.isInteger(clears) || clears < 1 || clears > 99) return fail("闯关数据无效");
        const campaignScore = level * 100000 + starsTotal * 10000 + hp * 100 + Math.min(kills, 99) * 10 + Math.max(0, 999 - Math.min(seconds, 999));
        await prepareCampaign(env.DB);
        await env.DB.prepare(`INSERT INTO expedition_ranks (player_id, name, highest_level, stars_total, campaign_score, clears, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(player_id) DO UPDATE SET name = excluded.name, highest_level = excluded.highest_level, stars_total = excluded.stars_total,
            campaign_score = excluded.campaign_score, clears = excluded.clears, updated_at = excluded.updated_at
          WHERE excluded.highest_level > expedition_ranks.highest_level
             OR (excluded.highest_level = expedition_ranks.highest_level AND excluded.stars_total > expedition_ranks.stars_total)
             OR (excluded.highest_level = expedition_ranks.highest_level AND excluded.stars_total = expedition_ranks.stars_total AND excluded.campaign_score > expedition_ranks.campaign_score)`)
          .bind(playerId, name, level, starsTotal, campaignScore, clears, new Date().toISOString()).run();
        const { results } = await env.DB.prepare(bestCampaigns).all();
        return json({ ok: true, entries: results || [] });
      }

      if (url.pathname === "/api/daily-score" && request.method === "POST") {
        const body = await request.json().catch(() => null);
        const playerId = body?.playerId, date = body?.date, name = cleanName(body?.name);
        const score = Number(body?.score), hp = Number(body?.hp), kills = Number(body?.kills), seconds = Number(body?.seconds);
        if (!validPlayer(playerId) || !validDate(date) || !name || !Number.isInteger(score) || score < 0 || score > 100000 || !Number.isInteger(hp) || hp < 0 || hp > 20 || !Number.isInteger(kills) || kills < 0 || kills > 999 || !Number.isInteger(seconds) || seconds < 0 || seconds > 86400) return fail("挑战成绩无效");
        if (date !== currentWeek()[1]) return fail("仅可提交北京时间当天的挑战");
        await env.DB.prepare(`INSERT INTO daily_ranks (challenge_date, player_id, name, score, hp, kills, seconds, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(challenge_date, player_id) DO UPDATE SET name = excluded.name, score = excluded.score, hp = excluded.hp, kills = excluded.kills, seconds = excluded.seconds, updated_at = excluded.updated_at
          WHERE excluded.score > daily_ranks.score`)
          .bind(date, playerId, name, score, hp, kills, seconds, new Date().toISOString()).run();
        const { results } = await env.DB.prepare("SELECT name, score, hp, kills, seconds, updated_at FROM daily_ranks WHERE challenge_date = ? ORDER BY score DESC, seconds ASC, updated_at ASC LIMIT 50").bind(date).all();
        return json({ ok: true, date, entries: results || [] });
      }

      return fail("Not found", 404);
    } catch (error) {
      return fail("排行榜服务暂时不可用", 503);
    }
  },
};
