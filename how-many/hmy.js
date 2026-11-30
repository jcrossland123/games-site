/* How Many?: guess real-world numbers. The closer you get, the more points (up to 100 each). */
(async function () {
  const S = window.Shared, SITE = window.SITE, esc = S.esc;
  S.chrome("../");

  const ROUNDS = 5;
  const HM_LAUNCH = "2026-11-30"; // How Many? #1

  const app = document.getElementById("app");
  let raw;
  try { raw = await (await fetch("../data/how-many/questions.json", { cache: "no-store" })).json(); }
  catch (e) { app.innerHTML = `<div class="card empty"><h2>Couldn't load today's questions</h2><p>Check your connection and refresh.</p></div>`; return; }

  const isValid = q => q && q.approved !== false && q.question && Number(q.answer) > 0;
  const questions = (raw.questions || []).filter(isValid);
  const dailies = questions.filter(q => q.mode !== "practice");

  const day = (function () {
    const now = new Date(), [y, m, d] = HM_LAUNCH.split("-").map(Number);
    return Math.max(0, Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 864e5));
  })();
  const puzzleNo = day + 1;

  // Same 5 questions for everyone today: the next 5 in the list, looping if we run out.
  function todays() {
    if (dailies.length < ROUNDS) return [];
    return Array.from({ length: ROUNDS }, (_, i) => dailies[(day * ROUNDS + i) % dailies.length]);
  }
  // Endless: practice questions + dailies from past days (never spoils today or upcoming days).
  function endlessPool() {
    const used = Math.min(dailies.length, day * ROUNDS), today = new Set(todays().map(q => q.id));
    return questions.filter(q => q.mode === "practice").concat(dailies.slice(0, used).filter(q => !today.has(q.id)));
  }

  // ---------- Scoring ----------
  const ratio = (g, a) => (g > 0 ? Math.max(g, a) / Math.min(g, a) : Infinity);
  function points(g, a) {
    const r = ratio(g, a);
    if (r <= 1.02) return 100;
    return Math.max(0, Math.round(100 * (1 - Math.log(r) / Math.log(4)))); // 2x off = 50, 4x off = 0
  }
  function tile(g, a) {
    const r = ratio(g, a);
    return r <= 1.05 ? "🎯" : r <= 1.25 ? "🟩" : r <= 1.6 ? "🟨" : r <= 2.5 ? "🟧" : "🟥";
  }

  // Accepts 1665, 1,665, 1.5k, 2 million, 3bn, $40, 26.2
  function parseGuess(str) {
    let s = String(str || "").toLowerCase().replace(/[\s,$£€_]/g, "");
    if (!s) return null;
    const m = s.match(/^(\d*\.?\d+)(k|thousand|m|mil|million|mn|b|bn|billion|t|trillion)?$/);
    if (!m) return null;
    const mult = { k: 1e3, thousand: 1e3, m: 1e6, mil: 1e6, million: 1e6, mn: 1e6, b: 1e9, bn: 1e9, billion: 1e9, t: 1e12, trillion: 1e12 }[m[2]] || 1;
    const n = parseFloat(m[1]) * mult;
    return isFinite(n) && n > 0 ? n : null;
  }
  function num(n) {
    n = Number(n);
    if (n >= 1e12) return +(n / 1e12).toFixed(2) + " trillion";
    if (n >= 1e9) return +(n / 1e9).toFixed(2) + " billion";
    if (n >= 1e7) return +(n / 1e6).toFixed(2) + " million";
    return n.toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 2 : n < 1000 ? 1 : 0 });
  }
  const withUnit = (n, q) => `${num(n)}${q.unit ? " " + esc(q.unit) : ""}`;
  function howFar(g, a) {
    const r = ratio(g, a);
    if (r <= 1.005) return "Spot on!";
    const dir = g > a ? "too high" : "too low";
    return r < 2 ? `${Math.round(Math.abs(g - a) / a * 100)}% ${dir}` : `${r < 10 ? r.toFixed(1) : Math.round(r).toLocaleString("en-US")}× ${dir}`;
  }

  // ---------- Storage ----------
  const STATS = "hmy:stats", DAILY = "hmy:daily:" + day, BEST = "hmy:endless:best";
  const getStats = () => S.store.get(STATS, { played: 0, total: 0, streak: 0, maxStreak: 0, best: 0, lastDay: null });
  const getDaily = () => S.store.get(DAILY, { answers: [] });
  const curStreak = st => (st.lastDay === day || st.lastDay === day - 1) ? st.streak : 0;
  function finishDaily(score) {
    const st = getStats(); if (st.lastDay === day) return st;
    st.streak = st.lastDay === day - 1 ? st.streak + 1 : 1; st.maxStreak = Math.max(st.maxStreak, st.streak);
    st.played++; st.total += score; st.best = Math.max(st.best, score); st.lastDay = day;
    S.store.set(STATS, st); return st;
  }

  // ---------- Screens ----------
  function home() {
    const d = getDaily(), done = d.answers.length >= ROUNDS, streak = curStreak(getStats());
    const hasDaily = todays().length === ROUNDS, hasEndless = endlessPool().length > 0;
    app.innerHTML = `
      <section class="hm-title"><h1>How Many?</h1><p>Real numbers. How close can you get?</p></section>
      <ol class="howto">
        <li><span class="n">1</span>Read a question about the real world</li>
        <li><span class="n">2</span>Type your best guess. Bigger numbers are fine, like 2.5k or 3 million</li>
        <li><span class="n">3</span>Up to 100 points each for getting close. 5 questions a day</li>
      </ol>
      <div class="stack">
        ${hasDaily ? `<button class="btn" id="daily">${done ? "See today's results" : d.answers.length ? `Continue #${puzzleNo}` : `Play today's #${puzzleNo}`}</button>`
                   : `<div class="card empty">Today's questions aren't ready yet. Check back soon!</div>`}
        ${hasEndless ? `<button class="btn secondary" id="endless">Endless mode</button>` : ""}
      </div>
      ${streak ? `<p class="streak-line">🔥 ${streak}-day streak</p>` : ""}
      <p class="fine-note">🎯 within 5% · 🟩 within 25% · 🟨 within 60% · 🟧 within 2.5× · 🟥 further off</p>`;
    const db = document.getElementById("daily"); if (db) db.onclick = () => done ? results() : playDaily();
    const eb = document.getElementById("endless"); if (eb) eb.onclick = playEndless;
  }

  const dots = (answers, cur) => `<div class="dots">${Array.from({ length: ROUNDS }, (_, i) => {
    const a = answers[i]; return a ? `<span class="done">${a.tile}</span>` : `<span class="${i === cur ? "now" : ""}"></span>`; }).join("")}</div>`;

  function round({ q, headLeft, headRight, onAnswer, nextLabel, onNext, extra }) {
    app.innerHTML = `
      <div class="round-head"><span>${headLeft}</span>${headRight}</div>
      <div class="card qcard">
        ${q.category ? `<span class="cat">${esc(q.category)}</span>` : ""}
        <div class="q">${esc(q.question)}</div>
        <form class="guess-row" id="gf" autocomplete="off">
          <input id="g" type="text" inputmode="decimal" placeholder="Your guess" aria-label="Your guess" enterkeyhint="done">
          <button class="btn" type="submit">Guess</button>
        </form>
        <p class="hint" id="hint">&nbsp;</p>
      </div>
      <div id="after"></div>`;
    const input = document.getElementById("g"), hint = document.getElementById("hint");
    input.focus({ preventScroll: true });
    input.oninput = () => {
      const g = parseGuess(input.value); hint.classList.remove("bad");
      hint.innerHTML = input.value.trim() ? (g ? `= ${withUnit(g, q)}` : "Type a number, like 450 or 1.5k") : "&nbsp;";
    };
    document.getElementById("gf").onsubmit = e => {
      e.preventDefault();
      if (app.querySelector(".reveal")) return;
      const g = parseGuess(input.value);
      if (!g) { hint.textContent = "Type a number, like 450 or 1.5k"; hint.classList.add("bad"); return; }
      input.disabled = true; app.querySelector("#gf .btn").disabled = true;
      const a = Number(q.answer), p = points(g, a), t = tile(g, a);
      onAnswer({ id: q.id, guess: g, pts: p, tile: t });
      const cls = p >= 75 ? "good" : p >= 35 ? "mid" : "bad";
      document.getElementById("after").innerHTML = `
        <div class="card reveal">
          <div class="lbl">The answer</div>
          <div class="ans">${q.approx ? "<small>about</small> " : ""}${num(a)}${q.unit ? ` <small>${esc(q.unit)}</small>` : ""}</div>
          <p class="yours">You guessed ${withUnit(g, q)} · ${howFar(g, a)}</p>
          <div class="pts ${cls}">${t} +${p} points</div>
          ${q.fact ? `<div class="fact">${esc(q.fact)}${q.source ? `<div class="src">Source: ${q.source_url ? `<a href="${esc(q.source_url)}" target="_blank" rel="noopener nofollow">${esc(q.source)}</a>` : esc(q.source)}</div>` : ""}</div>` : ""}
          <div class="next-row"><button class="btn" id="next">${nextLabel}</button>${extra || ""}</div>
        </div>`;
      document.getElementById("next").onclick = onNext;
      const stop = document.getElementById("stop"); if (stop) stop.onclick = home;
      document.getElementById("after").scrollIntoView({ behavior: "smooth", block: "start" });
    };
  }

  function playDaily() {
    const qs = todays(), d = getDaily(), i = d.answers.length;
    if (i >= ROUNDS) return results();
    round({ q: qs[i], headLeft: `How Many? #${puzzleNo} · ${i + 1}/${ROUNDS}`, headRight: dots(d.answers, i),
      onAnswer: ans => { const cur = getDaily();
        if (cur.answers.length === i) { cur.answers.push(ans); S.store.set(DAILY, cur); }
        if (cur.answers.length >= ROUNDS) finishDaily(cur.answers.reduce((s, x) => s + x.pts, 0)); },
      nextLabel: i + 1 >= ROUNDS ? "See my results" : "Next question →", onNext: playDaily });
  }

  function results() {
    const d = getDaily(), qs = todays(), score = d.answers.reduce((s, x) => s + x.pts, 0);
    const st = finishDaily(score), streak = curStreak(st), grid = d.answers.map(a => a.tile).join("");
    const msg = score >= 450 ? "Human calculator! 🏆" : score >= 350 ? "Seriously good guessing." : score >= 250 ? "Solid instincts." : score >= 150 ? "In the right ballpark… sometimes." : "The numbers got you today! 😅";
    app.innerHTML = `
      <section class="results">
        <div class="round-head"><span>How Many? #${puzzleNo}</span>${dots(d.answers, -1)}</div>
        <div class="score">${score}</div><div class="of">out of ${ROUNDS * 100}</div>
        <div class="grid">${grid}</div><div class="msg">${msg}</div>
        <div class="recap">${d.answers.map((a, i) => { const q = qs[i] || {}; return `<div>${a.tile} ${esc(q.question || "")}<br><b>${num(q.answer)}</b> ${esc(q.unit || "")} · you said ${num(a.guess)} · +${a.pts}</div>`; }).join("")}</div>
        <div class="stack"><button class="btn" id="share">Share my score</button></div>
        <div class="stats">
          <div><b>${st.played}</b><span>Played</span></div>
          <div><b>${st.played ? Math.round(st.total / st.played) : 0}</b><span>Avg score</span></div>
          <div><b>${streak}</b><span>Streak</span></div>
          <div><b>${st.best}</b><span>Best</span></div>
        </div>
        <div class="stack">${endlessPool().length ? `<button class="btn secondary" id="endless">Keep playing: Endless mode</button>` : ""}<a class="btn ghost" href="../index.html">More games</a></div>
        <div class="countdown">Next questions in<b id="cd">${S.untilMidnight()}</b></div>
      </section>`;
    const text = `How Many? #${puzzleNo} 🔢 ${score}/${ROUNDS * 100}\n${grid}${streak > 1 ? `\n🔥 ${streak}-day streak` : ""}\n${SITE.siteUrl}/how-many/`;
    document.getElementById("share").onclick = () => S.share(text);
    const eb = document.getElementById("endless"); if (eb) eb.onclick = playEndless;
    clearInterval(window._cd);
    window._cd = setInterval(() => { const el = document.getElementById("cd"); if (!el) return clearInterval(window._cd); el.textContent = S.untilMidnight(); }, 1000);
  }

  let run = 0, count = 0, last = null;
  function playEndless() {
    const pool = endlessPool(); let options = pool.filter(q => q !== last);
    if (!options.length) options = pool;
    const q = options[Math.floor(Math.random() * options.length)]; last = q;
    round({ q, headLeft: "Endless mode", headRight: `<span>${count ? `Avg ${Math.round(run / count)} · ` : ""}Best ${S.store.get(BEST, 0)}</span>`,
      onAnswer: a => { run += a.pts; count++; if (a.pts > S.store.get(BEST, 0)) S.store.set(BEST, a.pts); },
      nextLabel: "Next →", onNext: playEndless, extra: `<button class="btn ghost-dark" id="stop">Stop</button>` });
  }

  home();
})();
