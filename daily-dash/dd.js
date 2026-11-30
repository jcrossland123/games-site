/* Daily Dash: 60 seconds of trivia. +2 right, -1 wrong, 0 pass. One run a day + leaderboard. */
(async function () {
  const S = window.Shared, SITE = window.SITE, esc = S.esc;
  S.chrome("../");

  const SECONDS = 60, PTS_RIGHT = 2, PTS_WRONG = -1;
  const DASH_LAUNCH = "2026-11-30"; // Daily Dash #1 (must match functions/api/dash.js)
  const API = "/api/dash";

  const app = document.getElementById("app");
  let raw;
  try { raw = await (await fetch("../data/daily-dash/questions.json", { cache: "no-store" })).json(); }
  catch (e) { app.innerHTML = `<div class="card empty"><h2>Couldn't load today's questions</h2><p>Check your connection and refresh.</p></div>`; return; }

  const PER_DAY = raw.per_day || 30;
  const pool = (raw.questions || []).filter(q => q && q.approved !== false && q.question && q.answer && Array.isArray(q.wrong) && q.wrong.length === 3);

  // Day number from the player's local calendar date (like the other games).
  const day = (function () {
    const now = new Date(), [y, m, d] = DASH_LAUNCH.split("-").map(Number);
    return Math.max(0, Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 864e5));
  })();
  const puzzleNo = day + 1;

  // Same questions for everyone today: the next PER_DAY questions in the list, looping if we run out.
  function todays() {
    if (pool.length < PER_DAY) return [];
    return Array.from({ length: PER_DAY }, (_, k) => {
      const q = pool[(day * PER_DAY + k) % pool.length];
      const opts = [q.answer, ...q.wrong].map((text, orig) => ({ text, orig })); // orig 0 = right answer
      return { ...q, opts: S.shuffle(opts, S.rng(S.hash(`dd-${day}-${k}`))) };
    });
  }
  const QS = todays();

  // ---------- Storage ----------
  const STATS = "dd:stats", DAILY = "dd:daily:" + day;
  const pid = S.store.get("dd:pid", null) || (function () {
    const id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, "");
    S.store.set("dd:pid", id); return id;
  })();
  const getStats = () => S.store.get(STATS, { played: 0, total: 0, streak: 0, maxStreak: 0, best: null, lastDay: null });
  const getDaily = () => S.store.get(DAILY, { started: null, answers: [], done: false, submitted: null });
  const setDaily = d => S.store.set(DAILY, d);
  const curStreak = st => (st.lastDay === day || st.lastDay === day - 1) ? st.streak : 0;

  const tally = answers => {
    const r = answers.filter(a => a === 0).length, p = answers.filter(a => a === null).length, w = answers.length - r - p;
    return { right: r, wrong: w, passed: p, score: r * PTS_RIGHT + w * PTS_WRONG };
  };
  function finishDaily(score) {
    const st = getStats(); if (st.lastDay === day) return st;
    st.streak = st.lastDay === day - 1 ? st.streak + 1 : 1; st.maxStreak = Math.max(st.maxStreak, st.streak);
    st.played++; st.total += score; st.best = st.best === null ? score : Math.max(st.best, score); st.lastDay = day;
    S.store.set(STATS, st); return st;
  }

  // ---------- Home ----------
  function home() {
    const d = getDaily(), streak = curStreak(getStats());
    if (d.started && !d.done) return play(); // came back mid-run: the clock kept ticking
    app.innerHTML = `
      <section class="dd-title"><h1>Daily Dash</h1><p>60 seconds. How much do you know?</p></section>
      <ol class="howto">
        <li><span class="n">60s</span>Answer as many questions as you can</li>
        <li><span class="n">+2</span>for every right answer</li>
        <li><span class="n">−1</span>for every wrong one. Not sure? Pass for 0</li>
        <li><span class="n">1×</span>One run a day. Same questions for everyone</li>
      </ol>
      <div class="stack">
        ${QS.length ? `<button class="btn" id="go">${d.done ? "See today's results" : `Start Dash #${puzzleNo}`}</button>`
                    : `<div class="card empty">Today's questions aren't ready yet. Check back soon!</div>`}
        <button class="btn secondary" id="lb">Leaderboard</button>
      </div>
      ${streak ? `<p class="streak-line">🔥 ${streak}-day streak</p>` : ""}
      <p class="fine-note">The clock starts as soon as you press Start, and it keeps running if you leave the page.</p>`;
    const go = document.getElementById("go"); if (go) go.onclick = () => d.done ? results() : play();
    document.getElementById("lb").onclick = boardOnly;
  }

  // ---------- Playing ----------
  let timer = null;
  function play() {
    const d = getDaily();
    if (!d.started) { d.started = Date.now(); setDaily(d); }
    let locked = false;
    const left = () => Math.max(0, SECONDS - (Date.now() - getDaily().started) / 1000);

    function end() { clearInterval(timer); timer = null; const cur = getDaily(); cur.done = true; setDaily(cur); finishDaily(tally(cur.answers).score); results(true); }

    function show() {
      const cur = getDaily(), i = cur.answers.length;
      if (i >= QS.length || left() <= 0) return end();
      const q = QS[i], t = tally(cur.answers);
      app.innerHTML = `
        <div class="hud">
          <div><div class="lbl">Score</div><div class="val" id="sc">${t.score}</div></div>
          <div class="clock" id="clock"><span id="secs">${Math.ceil(left())}</span></div>
          <div class="right"><div class="lbl">Question</div><div class="val">${i + 1}</div></div>
        </div>
        <div class="qcard">
          <span class="cat">${esc(q.category || "Trivia")}</span>
          <div class="q">${esc(q.question)}</div>
          <div class="opts">${q.opts.map((o, k) => `<button class="opt" data-k="${k}">${esc(o.text)}</button>`).join("")}</div>
        </div>
        <button class="btn ghost pass" id="pass">Pass (0)</button>
        <div class="flash" id="flash"></div>`;
      locked = false;
      const btns = [...app.querySelectorAll(".opt")];
      btns.forEach(b => b.onclick = () => answer(q.opts[+b.dataset.k].orig, b, btns, q));
      document.getElementById("pass").onclick = () => answer(null, null, btns, q);
      tick();
    }

    function answer(orig, btn, btns, q) {
      if (locked || left() <= 0) return; locked = true;
      const cur = getDaily(); cur.answers.push(orig); setDaily(cur);
      const flash = document.getElementById("flash");
      btns.forEach(b => b.disabled = true); document.getElementById("pass").disabled = true;
      if (orig === null) { flash.className = "flash skip"; flash.textContent = "Passed · 0"; }
      else if (orig === 0) { btn.classList.add("right"); flash.className = "flash good"; flash.textContent = "+2"; }
      else {
        btn.classList.add("wrong"); btns.find(b => q.opts[+b.dataset.k].orig === 0).classList.add("right");
        flash.className = "flash bad"; flash.textContent = "−1";
      }
      document.getElementById("sc").textContent = tally(cur.answers).score;
      setTimeout(show, orig === 0 || orig === null ? 350 : 750);
    }

    function tick() {
      const l = left(), c = document.getElementById("clock"), s = document.getElementById("secs");
      if (c) { c.style.setProperty("--p", (l / SECONDS * 100) + "%"); c.classList.toggle("low", l <= 10); }
      if (s) s.textContent = Math.ceil(l);
      if (l <= 0) end();
    }

    clearInterval(timer); timer = setInterval(tick, 100);
    show();
  }

  // ---------- Results ----------
  function results(justFinished) {
    const d = getDaily(), t = tally(d.answers), st = finishDaily(t.score), streak = curStreak(st);
    const msg = t.score >= 40 ? "Unstoppable! 🏆" : t.score >= 30 ? "Brainiac! 🧠" : t.score >= 20 ? "Seriously quick!" :
      t.score >= 12 ? "Nice dash!" : t.score >= 5 ? "Warming up." : "Tomorrow's your day!";
    const marks = d.answers.map(a => a === 0 ? "🟩" : a === null ? "⬜" : "🟥");
    const grid = []; for (let i = 0; i < marks.length; i += 10) grid.push(marks.slice(i, i + 10).join(""));
    app.innerHTML = `
      <section class="results">
        <div class="round-head"><span>Daily Dash #${puzzleNo}</span></div>
        <div class="score">${t.score}<small> pts</small></div>
        <div class="tally">✅ ${t.right} &nbsp; ❌ ${t.wrong} &nbsp; ⏭️ ${t.passed}</div>
        <div class="msg">${msg}</div>
        <div class="stack"><button class="btn" id="share">Share my score</button></div>
        <div id="board"></div>
        <div class="stats">
          <div><b>${st.played}</b><span>Played</span></div>
          <div><b>${st.played ? Math.round(st.total / st.played) : 0}</b><span>Avg score</span></div>
          <div><b>${streak}</b><span>Streak</span></div>
          <div><b>${st.best ?? 0}</b><span>Best</span></div>
        </div>
        <div class="stack"><a class="btn ghost" href="../index.html">More games</a></div>
        <div class="countdown">Next Dash in<b id="cd">${S.untilMidnight()}</b></div>
      </section>`;
    const text = `Daily Dash #${puzzleNo} ⚡ ${t.score} pts\n✅ ${t.right} ❌ ${t.wrong} ⏭️ ${t.passed}\n${grid.join("\n")}${streak > 1 ? `\n🔥 ${streak}-day streak` : ""}\n${SITE.siteUrl}/daily-dash/`;
    document.getElementById("share").onclick = () => S.share(text);
    board(document.getElementById("board"), { canJoin: true, focus: justFinished });
    clearInterval(window._cd);
    window._cd = setInterval(() => { const el = document.getElementById("cd"); if (!el) return clearInterval(window._cd); el.textContent = S.untilMidnight(); }, 1000);
  }

  function boardOnly() {
    app.innerHTML = `<section class="dd-title"><h1>Daily Dash</h1><p>Leaderboard</p></section><div id="board"></div>
      <div class="stack"><button class="btn secondary" id="back">← Back</button></div>`;
    document.getElementById("back").onclick = home;
    board(document.getElementById("board"), { canJoin: getDaily().done });
  }

  // ---------- Leaderboard ----------
  async function board(el, { canJoin, focus }) {
    let tab = "today", data = null, err = false;
    async function load() {
      try {
        const r = await fetch(`${API}?day=${day}&pid=${pid}`, { cache: "no-store" });
        data = await r.json(); err = !r.ok || !data.ok;
      } catch (e) { err = true; }
      draw();
    }
    function rows(list, mine) {
      if (!list.length) return `<p class="note">No scores yet. Be the first!</p>`;
      const medal = i => ["🥇", "🥈", "🥉"][i] || i + 1;
      return `<ol class="rows">${list.map((r, i) => `<li class="${r.me ? "me" : ""}"><span class="rk">${medal(i)}</span>
        <span class="nm">${esc(r.name)}${r.day !== undefined ? `<small>#${r.day + 1}</small>` : ""}</span><span class="pt">${r.score}</span></li>`).join("")}</ol>${mine || ""}`;
    }
    function draw() {
      const d = getDaily();
      if (err) { el.innerHTML = `<div class="board"><h2>Leaderboard</h2><p class="note">The leaderboard isn't available right now. Your score is saved on this device.</p></div>`; return; }
      const mine = data.me ? `<p class="myrank">You're #${data.me.rank} of ${data.total} today with ${data.me.score} pts</p>` : "";
      const joined = !!data.me || !!d.submitted;
      el.innerHTML = `
        <div class="board">
          <h2>Leaderboard</h2>
          <div class="tabs"><button data-t="today" class="${tab === "today" ? "on" : ""}">Today</button><button data-t="all" class="${tab === "all" ? "on" : ""}">All-time best</button></div>
          ${tab === "today" ? rows(data.today, mine) + `<p class="note">${data.total} player${data.total === 1 ? "" : "s"} today</p>` : rows(data.allTime)}
          ${canJoin && !joined ? `
            <form class="join" id="join"><input id="nm" maxlength="16" placeholder="Your nickname" autocomplete="nickname" value="${esc(S.store.get("dd:name", ""))}">
            <button class="btn" type="submit">Add my score</button></form><div class="join-msg" id="jm"></div>` : ""}
        </div>`;
      el.querySelectorAll(".tabs button").forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      const f = document.getElementById("join");
      if (f) {
        if (focus) { focus = false; setTimeout(() => document.getElementById("nm").focus({ preventScroll: true }), 50); }
        f.onsubmit = async e => {
          e.preventDefault();
          const name = document.getElementById("nm").value.trim(), jm = document.getElementById("jm"), btn = f.querySelector("button");
          if (name.length < 2) { jm.textContent = "Nicknames need at least 2 characters."; return; }
          btn.disabled = true; jm.textContent = "";
          try {
            const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ day, pid, name, answers: getDaily().answers }) });
            const res = await r.json();
            if (!res.ok) { jm.textContent = res.error || "Couldn't add your score. Try again."; btn.disabled = false; return; }
            S.store.set("dd:name", name);
            const cur = getDaily(); cur.submitted = { name, rank: res.rank }; setDaily(cur);
            S.toast(`You're #${res.rank} today!`);
            load();
          } catch (e2) { jm.textContent = "Couldn't reach the leaderboard. Try again."; btn.disabled = false; }
        };
      }
    }
    el.innerHTML = `<div class="board"><h2>Leaderboard</h2><p class="note">Loading…</p></div>`;
    load();
  }

  home();
})();
