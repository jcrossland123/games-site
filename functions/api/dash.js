// Daily Dash leaderboard (Cloudflare Pages Function + D1 database bound as "DB").
//   GET  /api/dash?day=N&pid=X  -> today's top 20, all-time top 20, player count, your rank
//   POST /api/dash {day, pid, name, answers}  -> adds your score (checked against the real answers)
import data from "../../data/daily-dash/questions.json";

const DASH_LAUNCH = Date.UTC(2026, 10, 30); // 2026-11-30 = Daily Dash #1 (must match daily-dash/dd.js)
const PTS_RIGHT = 2, PTS_WRONG = -1, TOP = 20, MAX_PER_IP_PER_DAY = 6;

// Blocked anywhere inside a nickname, and blocked as a whole word.
const BLOCKED = ["fuck", "shit", "cunt", "nigg", "fagg", "bitch", "whore", "slut", "nazi", "hitler", "penis", "vagina",
  "pussy", "twat", "wank", "retard", "kike", "porn", "asshole"];
const BLOCKED_WORDS = ["sex", "anal", "arse", "ass", "spic", "dick", "cock", "fag", "rape", "chink", "bastard", "tits"];

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

let ready = false;
async function setup(db) {
  if (ready) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS dash_scores (
      day INTEGER NOT NULL, pid TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL,
      correct INTEGER NOT NULL, wrong INTEGER NOT NULL, passed INTEGER NOT NULL,
      iph TEXT, created INTEGER NOT NULL, PRIMARY KEY (day, pid))`),
    db.prepare(`CREATE INDEX IF NOT EXISTS dash_by_day ON dash_scores (day, score DESC, created)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS dash_by_score ON dash_scores (score DESC, created)`)
  ]);
  ready = true;
}

function serverDay() { return Math.floor((Date.now() - DASH_LAUNCH) / 864e5); }

function todaysQuestions(day) {
  const per = data.per_day || 30;
  const pool = (data.questions || []).filter(q => q && q.approved !== false && q.question && q.answer && Array.isArray(q.wrong) && q.wrong.length === 3);
  if (pool.length < per) return [];
  return Array.from({ length: per }, (_, k) => pool[(day * per + k) % pool.length]);
}

function cleanName(raw) {
  const name = String(raw || "").normalize("NFKC").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 16) return { error: "Nicknames need 2–16 characters." };
  if (!/^[\p{L}\p{N} ._'-]+$/u.test(name)) return { error: "Use letters, numbers, spaces, dots, dashes or apostrophes." };
  const flat = name.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/\$/g, "s");
  const words = name.toLowerCase().split(/[^a-z0-9]+/);
  if (BLOCKED.some(w => flat.includes(w)) || words.some(w => BLOCKED_WORDS.includes(w))) return { error: "Please pick a different nickname." };
  return { name };
}

async function sha(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ ok: false, error: "Leaderboard not set up yet." }, 503);
  await setup(env.DB);
  const url = new URL(request.url);
  const day = Number.parseInt(url.searchParams.get("day"), 10);
  const pid = String(url.searchParams.get("pid") || "").slice(0, 64);
  if (!Number.isInteger(day) || day < 0) return json({ ok: false, error: "Bad day." }, 400);

  const [today, allTime, count, mine] = await env.DB.batch([
    env.DB.prepare(`SELECT name, score, pid FROM dash_scores WHERE day = ? ORDER BY score DESC, created ASC LIMIT ?`).bind(day, TOP),
    env.DB.prepare(`SELECT name, score, day, pid FROM dash_scores ORDER BY score DESC, created ASC LIMIT ?`).bind(TOP),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM dash_scores WHERE day = ?`).bind(day),
    env.DB.prepare(`SELECT score, created FROM dash_scores WHERE day = ? AND pid = ?`).bind(day, pid)
  ]);

  let me = null;
  if (pid && mine.results.length) {
    const { score, created } = mine.results[0];
    const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM dash_scores WHERE day = ? AND (score > ? OR (score = ? AND created < ?))`)
      .bind(day, score, score, created).first();
    me = { score, rank: r.n + 1 };
  }
  const strip = rows => rows.map(({ pid: p, ...rest }) => ({ ...rest, me: !!pid && p === pid }));
  return json({ ok: true, day, total: count.results[0].n, today: strip(today.results), allTime: strip(allTime.results), me });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: "Leaderboard not set up yet." }, 503);
  await setup(env.DB);
  let body;
  try { body = await request.json(); } catch (e) { return json({ ok: false, error: "Bad request." }, 400); }

  const day = body.day, pid = String(body.pid || "");
  const sd = serverDay();
  // Players use their own calendar date, so allow a day either side of UTC.
  if (!Number.isInteger(day) || day < sd - 1 || day > sd + 1 || day < 0) return json({ ok: false, error: "That Dash has closed." }, 400);
  if (!/^[a-zA-Z0-9]{8,64}$/.test(pid)) return json({ ok: false, error: "Bad request." }, 400);

  const n = cleanName(body.name);
  if (n.error) return json({ ok: false, error: n.error }, 400);

  const qs = todaysQuestions(day), answers = body.answers;
  if (!Array.isArray(answers) || answers.length > qs.length || !answers.every(a => a === null || [0, 1, 2, 3].includes(a)))
    return json({ ok: false, error: "Bad request." }, 400);

  // Option 0 is always the right answer in the original list (the game shuffles what players see).
  const correct = answers.filter(a => a === 0).length, passed = answers.filter(a => a === null).length;
  const wrong = answers.length - correct - passed, score = correct * PTS_RIGHT + wrong * PTS_WRONG;

  const ip = request.headers.get("CF-Connecting-IP") || "";
  const iph = await sha(`${ip}|${day}|dash`);
  const fromIp = await env.DB.prepare(`SELECT COUNT(*) AS n FROM dash_scores WHERE day = ? AND iph = ?`).bind(day, iph).first();
  if (fromIp.n >= MAX_PER_IP_PER_DAY) return json({ ok: false, error: "Too many scores from this network today." }, 429);

  const created = Date.now();
  const ins = await env.DB.prepare(`INSERT OR IGNORE INTO dash_scores (day, pid, name, score, correct, wrong, passed, iph, created)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(day, pid, n.name, score, correct, wrong, passed, iph, created).run();
  if (!ins.meta.changes) return json({ ok: false, error: "You've already added a score today." }, 409);

  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM dash_scores WHERE day = ? AND (score > ? OR (score = ? AND created < ?))`)
    .bind(day, score, score, created).first();
  return json({ ok: true, score, rank: r.n + 1 });
}
