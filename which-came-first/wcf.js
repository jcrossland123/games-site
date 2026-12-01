/* Which Came First?: two things from history, tap the one that came first */
(async function () {
  const S = window.Shared, SITE = window.SITE, esc = S.esc;
  S.chrome("../");

  const ROUNDS = 10;
  const WCF_LAUNCH = "2026-11-30"; // Which Came First? #1

  const app = document.getElementById("app");
  let raw;
  try { raw = await (await fetch("../data/which-came-first/items.json", { cache: "no-store" })).json(); }
  catch (e) { app.innerHTML = `<div class="card empty"><h2>Couldn't load today's questions</h2><p>Check your connection and refresh.</p></div>`; return; }

  const items = (raw.items || []).filter(x => x && x.approved !== false && x.name && Number.isFinite(Number(x.year)));
  const NOW = new Date().getFullYear();

  // Good pairs: not the same year, not too far apart (so it's a real puzzle), and
  // extra room when a date is only approximate so the answer is never in doubt.
  function okPair(a, b) {
    const ya = Number(a.year), yb = Number(b.year);
    if (ya === yb || a.id === b.id) return false;
    const gap = Math.abs(ya - yb), age = NOW - Math.min(ya, yb);
    if ((a.circa || b.circa) && gap < Math.max(15, 0.1 * age)) return false;
    return gap <= Math.max(30, 0.3 * age);
  }
  const allPairs = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++)
    if (okPair(items[i], items[j])) allPairs.push([items[i], items[j]]);

  // Alliteration: pairs whose names start with the same letter (Play-Doh vs Pluto) are extra fun,
  // so from day 2 on each day's 10 includes up to ALLIT of them.
  const ALLIT = 4;
  const lead = n => { const m = String(n).replace(/^(the|a|an)\s+/i, "").replace(/^(first|modern|original|oldest)\s+/i, "").match(/[a-z]/i); return m ? m[0].toUpperCase() : ""; };
  const allitPairs = allPairs.filter(([a, b]) => lead(a.name) && lead(a.name) === lead(b.name));

  const day = (function () {
    const now = new Date(), [y, m, d] = WCF_LAUNCH.split("-").map(Number);
    return Math.max(0, Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 864e5));
  })();
  const puzzleNo = day + 1;

  // Same 10 matchups for everyone today, without repeating an item.
  function todays() {
    if (allPairs.length < ROUNDS) return [];
    const rand = S.rng(S.hash("wcf-" + day));
    const used = new Set(), picks = [];
    const take = (list, max) => { for (const p of list) { if (picks.length < max && !used.has(p[0].id) && !used.has(p[1].id)) { picks.push(p); used.add(p[0].id); used.add(p[1].id); } } };
    if (day >= 1) take(S.shuffle(allitPairs, S.rng(S.hash("wcf-allit-" + day))), ALLIT);   // day 0 (#1) stays as it was
    const pool = S.shuffle(allPairs, rand);
    take(pool, ROUNDS);
    for (const p of pool) { if (picks.length < ROUNDS && !picks.includes(p)) picks.push(p); }
    const order = day >= 1 ? S.shuffle(picks, S.rng(S.hash("wcf-order-" + day))) : picks;
    return order.map((p, i) => (S.rng(S.hash(`wcf-${day}-${i}`))() < .5 ? [p[1], p[0]] : p));
  }

  const STATS = "wcf:stats", DAILY = "wcf:daily:" + day, BEST = "wcf:endless:best";
  const getStats = () => S.store.get(STATS, { played: 0, total: 0, streak: 0, maxStreak: 0, best: 0, lastDay: null });
  const getDaily = () => S.store.get(DAILY, { answers: [] });
  const curStreak = st => (st.lastDay === day || st.lastDay === day - 1) ? st.streak : 0;
  function finishDaily(score) {
    const st = getStats(); if (st.lastDay === day) return st;
    st.streak = st.lastDay === day - 1 ? st.streak + 1 : 1; st.maxStreak = Math.max(st.maxStreak, st.streak);
    st.played++; st.total += score; st.best = Math.max(st.best, score); st.lastDay = day;
    S.store.set(STATS, st); return st;
  }

  const yearLabel = x => { const y = Number(x.year); return (x.circa ? "c. " : "") + (y < 0 ? `${-y} BC` : y < 1000 ? `AD ${y}` : String(y)); };
  function gapText(a, b) {
    const g = Math.abs(Number(a.year) - Number(b.year));
    const n = g.toLocaleString("en-US");
    return (a.circa || b.circa ? "about " : "") + (g === 1 ? "1 year" : `${n} years`);
  }

  // ---------- Screens ----------
  function home() {
    const d = getDaily(), done = d.answers.length >= ROUNDS, streak = curStreak(getStats());
    const hasDaily = todays().length === ROUNDS;
    app.innerHTML = `
      <section class="wcf-title"><h1>Which Came First?</h1><p>Two things from history. Which happened first?</p></section>
      <ol class="howto">
        <li><span class="n">1</span>See two inventions, events or brands</li>
        <li><span class="n">2</span>Tap the one that came first</li>
        <li><span class="n">3</span>10 matchups a day. Some will surprise you!</li>
      </ol>
      <div class="stack">
        ${hasDaily ? `<button class="btn" id="daily">${done ? "See today's results" : d.answers.length ? `Continue #${puzzleNo}` : `Play today's #${puzzleNo}`}</button>`
                   : `<div class="card empty">Today's matchups aren't ready yet. Check back soon!</div>`}
        ${allPairs.length ? `<button class="btn secondary" id="endless">Endless mode</button>` : ""}
      </div>
      ${streak ? `<p class="streak-line">🔥 ${streak}-day streak</p>` : ""}`;
    const db = document.getElementById("daily"); if (db) db.onclick = () => done ? results() : playDaily();
    const eb = document.getElementById("endless"); if (eb) eb.onclick = playEndless;
  }

  const dots = (answers, cur) => `<div class="dots">${Array.from({ length: ROUNDS }, (_, i) => {
    const a = answers[i]; return `<span class="${a ? (a.right ? "ok" : "no") : i === cur ? "now" : ""}"></span>`; }).join("")}</div>`;

  const card = (x, side) => `
    <button class="thing" data-side="${side}">
      <span class="cat">${esc(x.category || "")}</span>
      <span class="name">${esc(x.name)}</span>
      <span class="detail">${esc(x.detail || "")}</span>
      <span class="yr" hidden></span>
    </button>`;

  function round({ pair, headLeft, headRight, onAnswer, nextLabel, onNext, extra }) {
    const [a, b] = pair;
    app.innerHTML = `
      <div class="round-head"><span>${headLeft}</span>${headRight}</div>
      <p class="ask">Which came first?</p>
      <div class="versus">${card(a, 0)}<div class="vs">OR</div>${card(b, 1)}</div>
      <div id="after"></div>`;
    const cards = [...app.querySelectorAll(".thing")];
    cards.forEach(c => c.onclick = () => {
      if (app.querySelector(".thing.picked")) return;
      const pick = +c.dataset.side, win = Number(a.year) < Number(b.year) ? 0 : 1, right = pick === win;
      cards.forEach((el, i) => {
        el.disabled = true; el.classList.add(i === win ? "winner" : "loser");
        if (i === pick) el.classList.add("picked");
        const yr = el.querySelector(".yr"); yr.hidden = false; yr.textContent = yearLabel(pair[i]);
      });
      onAnswer(right);
      document.getElementById("after").innerHTML = `
        <div class="card reveal">
          <div class="verdict ${right ? "good" : "bad"}">${right ? "Correct!" : "Not quite!"}</div>
          <p class="gap">${esc(pair[win].name)} came first, by ${gapText(a, b)}.</p>
          ${pair.map(x => x.fact ? `<div class="fact"><span>${esc(yearLabel(x))}</span> ${esc(x.fact)}${x.source_url ? ` <a class="src" href="${esc(x.source_url)}" target="_blank" rel="noopener nofollow">${esc(x.source || "Source")}</a>` : ""}</div>` : "").join("")}
          <div class="next-row"><button class="btn" id="next">${nextLabel}</button>${extra || ""}</div>
        </div>`;
      document.getElementById("next").onclick = onNext;
      const stop = document.getElementById("stop"); if (stop) stop.onclick = home;
      document.getElementById("after").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function playDaily() {
    const ps = todays(), d = getDaily(), i = d.answers.length;
    if (i >= ROUNDS) return results();
    round({ pair: ps[i], headLeft: `#${puzzleNo} · ${i + 1}/${ROUNDS}`, headRight: dots(d.answers, i),
      onAnswer: right => { const cur = getDaily();
        if (cur.answers.length === i) { cur.answers.push({ a: ps[i][0].id, b: ps[i][1].id, right }); S.store.set(DAILY, cur); }
        if (cur.answers.length >= ROUNDS) finishDaily(cur.answers.filter(x => x.right).length); },
      nextLabel: i + 1 >= ROUNDS ? "See my results" : "Next →", onNext: playDaily });
  }

  function results() {
    const d = getDaily(), score = d.answers.filter(a => a.right).length;
    const st = finishDaily(score), streak = curStreak(st);
    const tiles = d.answers.map(a => a.right ? "🟩" : "🟥");
    const grid = tiles.slice(0, 5).join("") + "\n" + tiles.slice(5).join("");
    const msg = score >= 10 ? "Perfect! A walking history book 🏆" : score >= 8 ? "Brilliant sense of time." : score >= 6 ? "Pretty good timeline!" : score >= 4 ? "History is tricky!" : "Time travel is confusing! 😅";
    app.innerHTML = `
      <section class="results">
        <div class="round-head"><span>Which Came First? #${puzzleNo}</span></div>
        <div class="score">${score}/${ROUNDS}</div><div class="grid">${grid.replace("\n", "<br>")}</div><div class="msg">${msg}</div>
        <div class="stack"><button class="btn" id="share">Share my score</button></div>
        <div class="stats">
          <div><b>${st.played}</b><span>Played</span></div>
          <div><b>${st.played ? Math.round(st.total / st.played * 10) / 10 : 0}</b><span>Avg score</span></div>
          <div><b>${streak}</b><span>Streak</span></div>
          <div><b>${st.best}</b><span>Best</span></div>
        </div>
        <div class="stack"><button class="btn secondary" id="endless">Keep playing: Endless mode</button><a class="btn ghost" href="../index.html">More games</a></div>
        <div class="countdown">Next matchups in<b id="cd">${S.untilMidnight()}</b></div>
      </section>`;
    const text = `Which Came First? #${puzzleNo} ⏳ ${score}/${ROUNDS}\n${grid}${streak > 1 ? `\n🔥 ${streak}-day streak` : ""}\n${SITE.siteUrl}/which-came-first/`;
    document.getElementById("share").onclick = () => S.share(text);
    document.getElementById("endless").onclick = playEndless;
    clearInterval(window._cd);
    window._cd = setInterval(() => { const el = document.getElementById("cd"); if (!el) return clearInterval(window._cd); el.textContent = S.untilMidnight(); }, 1000);
  }

  let run = 0, last = null;
  function playEndless() {
    const src = allitPairs.length && Math.random() < .4 ? allitPairs : allPairs;
    let options = src.filter(p => p !== last);
    if (!options.length) options = allPairs;
    const p = options[Math.floor(Math.random() * options.length)]; last = p;
    const pair = Math.random() < .5 ? [p[1], p[0]] : p;
    round({ pair, headLeft: "Endless mode", headRight: `<span>Streak ${run} · Best ${S.store.get(BEST, 0)}</span>`,
      onAnswer: right => { run = right ? run + 1 : 0; if (run > S.store.get(BEST, 0)) S.store.set(BEST, run); },
      nextLabel: "Next →", onNext: playEndless, extra: `<button class="btn ghost-dark" id="stop">Stop</button>` });
  }

  home();
})();
