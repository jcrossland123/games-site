// Share counter (Cloudflare Pages Function + the same D1 database as Daily Dash, bound as "DB").
//   POST /api/share {game, how}  -> adds 1 to today's count for that game ("how" = "shared" or "copied")
//   GET  /api/share?days=N       -> counts per game for the last N days (default 30), for the weekly report
// No personal data is stored: just date, game, how, and a count.

const GAMES = ["hivemind", "where-in-the-world", "rent-check", "say-what", "daily-dash", "how-many", "which-came-first"];
const HOWS = ["shared", "copied"];

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

let ready = false;
async function setup(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS share_counts (
    date TEXT NOT NULL, game TEXT NOT NULL, how TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (date, game, how))`).run();
  ready = true;
}

const today = () => new Date().toISOString().slice(0, 10);

export async function onRequestPost({ request, env }) {
  let body = {};
  try { body = JSON.parse(await request.text()); } catch (e) { return json({ ok: false }, 400); }
  const game = String(body.game || ""), how = String(body.how || "");
  if (!GAMES.includes(game) || !HOWS.includes(how)) return json({ ok: false }, 400);
  await setup(env.DB);
  await env.DB.prepare(`INSERT INTO share_counts (date, game, how, n) VALUES (?, ?, ?, 1)
    ON CONFLICT (date, game, how) DO UPDATE SET n = n + 1`).bind(today(), game, how).run();
  return json({ ok: true });
}

export async function onRequestGet({ request, env }) {
  const days = Math.min(365, Math.max(1, parseInt(new URL(request.url).searchParams.get("days")) || 30));
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  await setup(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT date, game, how, n FROM share_counts WHERE date >= ? ORDER BY date, game, how`).bind(since).all();
  const totals = {};
  for (const r of results) totals[r.game] = (totals[r.game] || 0) + r.n;
  return json({ since, totals, rows: results });
}
