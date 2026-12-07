/* ============================================================
   SITE SETTINGS: edit these values before launch.
   ============================================================ */
window.SITE = {
  studioName: "Good Guess Games",                 // your studio brand
  tagline: "Quick daily games for curious people.",
  siteUrl: "https://goodguessgames.com",            // your domain, no trailing slash
  contactEmail: "hello@goodguessgames.com",         // shown on the About / takedown page
  launchDate: "2026-11-29",                  // daily puzzle #1 (YYYY-MM-DD)

  // Games shown on the homepage. Add new games here.
  games: [
    { slug: "hivemind", name: "Hivemind", emoji: "🐝", color: "#FFC93C", status: "live",
      blurb: "Read a real headline and guess the internet's favorite comment." },
    { slug: "where-in-the-world", name: "Where in the World", emoji: "🌍", color: "#3DDC97", status: "live",
      blurb: "One photo. Somewhere on Earth. Can you place it?" },
    { slug: "rent-check", name: "Rent Check", emoji: "🏠", color: "#FF8A65", status: "live",
      blurb: "Two homes from around the world. Which costs more to rent?" },
    { slug: "say-what", name: "Say What?", emoji: "🗣️", color: "#4FC3F7", status: "live",
      blurb: "Hear a sentence. Can you name the language?" },
    { slug: "daily-dash", name: "Daily Dash", emoji: "⚡", color: "#B388FF", status: "live",
      blurb: "60 seconds of trivia. One run a day. Climb the leaderboard." },
    { slug: "how-many", name: "How Many?", emoji: "🔢", color: "#FF6FB5", status: "live",
      blurb: "Real-world numbers. Guess how many and score points for getting close." },
    { slug: "which-came-first", name: "Which Came First?", emoji: "⏳", color: "#FFAB40", status: "live",
      blurb: "Sliced bread or the parachute? Tap the one that came first." }
  ]
};

/* ============================================================
   SHARED HELPERS: used by every game. No need to edit.
   ============================================================ */
window.Shared = (function () {
  const SITE = window.SITE;

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
    }
  };

  function utcDay(y, m, d) { return Date.UTC(y, m, d) / 86400000; }

  // Days since launch, using the player's local calendar date (like Wordle).
  function dayNumber(date) {
    const now = date || new Date();
    const [ly, lm, ld] = SITE.launchDate.split("-").map(Number);
    return Math.floor(utcDay(now.getFullYear(), now.getMonth(), now.getDate()) - utcDay(ly, lm - 1, ld));
  }

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    // Final mix so similar strings (e.g. "hm-0-1", "hm-0-2") give very different seeds.
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return h >>> 0;
  }

  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    const next = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < 4; i++) next(); // warm up
    return next;
  }

  function shuffle(arr, rand) {
    const a = arr.slice(), r = rand || Math.random;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function fmt(n) {
    n = Number(n);
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
    if (n >= 1e4) return Math.round(n / 1e3) + "K";
    return n.toLocaleString();
  }

  function toast(msg) {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // Quietly counts a share (no personal data) so the weekly report can see which games get shared.
  function countShare(how) {
    try {
      const game = location.pathname.split("/").filter(Boolean)[0] || "";
      const body = JSON.stringify({ game, how });
      if (!(navigator.sendBeacon && navigator.sendBeacon("/api/share", new Blob([body], { type: "text/plain" }))))
        fetch("/api/share", { method: "POST", body, keepalive: true }).catch(() => {});
    } catch (e) {}
  }

  async function share(text) {
    if (navigator.share && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
      try { await navigator.share({ text }); countShare("shared"); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(text); toast("Copied! Paste it anywhere."); countShare("copied"); }
    catch (e) { window.prompt("Copy your result:", text); countShare("copied"); }
  }

  function untilMidnight() {
    const now = new Date(), m = new Date(now); m.setHours(24, 0, 0, 0);
    const s = Math.max(0, Math.floor((m - now) / 1000));
    const p = n => String(n).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  }

  // Header + footer on every page. `root` is the path back to the homepage ("" or "../").
  function chrome(root) {
    const header = document.querySelector("header.site");
    if (header) header.innerHTML = `<a class="brand" href="${root}index.html">${esc(SITE.studioName)}</a>`;
    const footer = document.querySelector("footer.site");
    if (footer) footer.innerHTML =
      `<a href="${root}index.html">All games</a> · <a href="${root}about.html">About &amp; contact</a>` +
      `<div class="fine">© ${new Date().getFullYear()} ${esc(SITE.studioName)}</div>`;
  }

  return { store, dayNumber, hash, rng, shuffle, esc, fmt, toast, share, untilMidnight, chrome };
})();
