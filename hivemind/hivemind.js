/* Hivemind: guess the internet's favorite comment */
(async function () {
  const S = window.Shared, SITE = window.SITE, esc = S.esc;
  S.chrome("../");

  // Platforms. Colors are generic (no logos). "metric" is the word used in the question.
  const PLATFORMS = [
    { name: "Daily Mail",   color: "#0B3D91", metric: "votes" },
    { name: "The Guardian", color: "#00897B", metric: "recommends" },
    { name: "NY Post",      color: "#C9184A", metric: "likes" },
    { name: "The Independent", color: "#6D597A", metric: "likes" },
    { name: "Reddit",       color: "#FF6B1A", metric: "upvotes" },
    { name: "Fox News",   color: "#2E86DE", metric: "likes" },
    { name: "CNN",        color: "#9D0208", metric: "likes" },
    { name: "Facebook",   color: "#6A4CFF", metric: "reactions" },
    { name: "X",          color: "#1F1F1F", metric: "likes" },
    { name: "YouTube",    color: "#E5383B", metric: "likes" }
  ];
  const ROUNDS = 5;
  const platformOf = name => PLATFORMS.find(p => p.name === name);
  const app = document.getElementById("app");

  // ---------- Load questions ----------
  let raw;
  try {
    const res = await fetch("../data/hivemind/questions.json", { cache: "no-store" });
    raw = await res.json();
  } catch (e) {
    app.innerHTML = `<div class="card empty"><h2>Couldn't load today's questions</h2><p>Check your connection and refresh.</p></div>`;
    return;
  }

  function isValid(q) {
    if (!q || q.approved === false || !q.headline || !platformOf(q.platform)) return false;
    if (!Array.isArray(q.comments) || q.comments.length !== 4) return false;
    if (!q.comments.every(c => c && String(c.text || "").trim() && Number.isFinite(Number(c.likes)))) return false;
    const likes = q.comments.map(c => Number(c.likes)).sort((a, b) => b - a);
    return likes[0] > likes[1]; // need one clear winner
  }
  const questions = (raw.questions || []).filter(isValid);
  const dailies = questions.filter(q => q.mode !== "practice");
  const day = Math.max(0, S.dayNumber());
  const puzzleNo = day + 1;

  function todaysQuestions() {
    if (dailies.length < ROUNDS) return [];
    return Array.from({ length: ROUNDS }, (_, i) => dailies[(day * ROUNDS + i) % dailies.length]);
  }
  // Endless pool: practice questions + dailies that have already been used (no spoilers).
  function endlessPool() {
    const usedDailies = Math.min(dailies.length, day * ROUNDS);
    const todayIds = new Set(todaysQuestions().map(q => q.id || q.headline));
    const past = dailies.slice(0, usedDailies).filter(q => !todayIds.has(q.id || q.headline));
    return questions.filter(q => q.mode === "practice").concat(past);
  }

  // ---------- Saved progress ----------
  const STATS_KEY = "hm:stats", DAILY_KEY = "hm:daily:" + day, BEST_KEY = "hm:endless:best";
  const getStats = () => S.store.get(STATS_KEY, { played: 0, dist: [0, 0, 0, 0, 0, 0], streak: 0, maxStreak: 0, lastDay: null });
  const getDaily = () => S.store.get(DAILY_KEY, { answers: [] });

  function currentStreak(st) { // streak breaks if a day was missed
    return (st.lastDay === day || st.lastDay === day - 1) ? st.streak : 0;
  }

  function recordDailyFinish(score) {
    const st = getStats();
    if (st.lastDay === day) return st;
    st.streak = st.lastDay === day - 1 ? st.streak + 1 : 1;
    st.maxStreak = Math.max(st.maxStreak, st.streak);
    st.played += 1; st.dist[score] += 1; st.lastDay = day;
    S.store.set(STATS_KEY, st);
    return st;
  }

  // ---------- Screens ----------
  function home() {
    const d = getDaily(), done = d.answers.length >= ROUNDS, streak = currentStreak(getStats());
    const hasDaily = todaysQuestions().length === ROUNDS, hasEndless = endlessPool().length > 0;
    app.innerHTML = `
      <section class="hm-title"><h1>Hivemind</h1><p>Can you guess the internet's favorite comment?</p></section>
      <ol class="howto">
        <li><span class="n">1</span>See which platform the headline is from</li>
        <li><span class="n">2</span>Read a real headline</li>
        <li><span class="n">3</span>Pick which of 4 real comments that crowd liked most</li>
      </ol>
      <div class="stack">
        ${hasDaily ? `<button class="btn" id="daily">${done ? "See today's results" : d.answers.length ? `Continue Hivemind #${puzzleNo}` : `Play today's Hivemind #${puzzleNo}`}</button>`
                   : `<div class="card empty">Today's puzzle isn't ready yet. Check back soon!</div>`}
        ${hasEndless ? `<button class="btn secondary" id="endless">Endless mode</button>` : ""}
      </div>
      ${streak ? `<p class="streak-line">🔥 ${streak}-day streak</p>` : ""}`;
    const db = document.getElementById("daily"); if (db) db.onclick = () => done ? results() : playDaily();
    const eb = document.getElementById("endless"); if (eb) eb.onclick = () => playEndless();
  }

  function dotsHTML(answers, current) {
    return `<div class="dots">${Array.from({ length: ROUNDS }, (_, i) =>
      `<span class="${i < answers.length ? (answers[i].correct ? "ok" : "no") : i === current ? "now" : ""}"></span>`).join("")}</div>`;
  }

  // One round: platform reveal, then question, then reveal of likes.
  function round({ q, headLeft, headRight, optionSeed, onAnswer, nextLabel, onNext, extraButtons }) {
    const p = platformOf(q.platform);
    app.innerHTML = `
      <div class="round-head"><span>${headLeft}</span>${headRight}</div>
      <div class="plat-reveal" style="--pc:${p.color}"><span class="from">This one's from</span><span class="pname">${esc(p.name)}</span></div>
      <div id="qArea"></div>`;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => {
      app.querySelector(".plat-reveal").classList.add("docked");
      showQuestion(q, p, optionSeed, onAnswer, nextLabel, onNext, extraButtons);
    }, reduce ? 150 : 850);
  }

  function showQuestion(q, p, optionSeed, onAnswer, nextLabel, onNext, extraButtons) {
    const rand = optionSeed != null ? S.rng(S.hash(optionSeed)) : Math.random;
    const order = S.shuffle([0, 1, 2, 3], rand);
    const max = Math.max(...q.comments.map(c => Number(c.likes)));
    const topIdx = q.comments.findIndex(c => Number(c.likes) === max);
    const area = document.getElementById("qArea");
    area.innerHTML = `
      <div class="card q-card">
        ${q.sample ? '<span class="sample-flag">Sample, not real</span>' : ""}
        <p class="prompt">Which <b style="color:${p.color}">${esc(p.name)}</b> comment got the most ${p.metric}?</p>
        <h2 class="headline">“${esc(q.headline)}”</h2>
        <div class="options">${order.map(i => `
          <button class="option" data-i="${i}">
            <span class="bar"></span>
            <div class="txt">${esc(q.comments[i].text)}</div>
            <div class="meta"><span class="tag" data-tag></span><span>${S.fmt(q.comments[i].likes)} ${p.metric}</span></div>
          </button>`).join("")}
        </div>
        <div id="after"></div>
      </div>`;
    area.querySelectorAll(".option").forEach(btn => btn.onclick = () => {
      const pick = Number(btn.dataset.i), correct = pick === topIdx;
      area.querySelector(".options").classList.add("revealed");
      area.querySelectorAll(".option").forEach(b => {
        const i = Number(b.dataset.i), tag = b.querySelector("[data-tag]");
        b.disabled = true;
        b.querySelector(".bar").style.width = (Number(q.comments[i].likes) / max * 100) + "%";
        if (i === topIdx) { b.classList.add("top"); tag.className = "tag good"; tag.textContent = "👑 Top comment"; }
        if (i === pick) { b.classList.add("picked"); if (!correct) { b.classList.add("wrong"); tag.className = "tag bad"; tag.textContent = "Your pick"; } }
      });
      onAnswer(correct, pick);
      document.getElementById("after").innerHTML = `
        <div class="verdict ${correct ? "good" : "bad"}">${correct ? pickOne(["Nailed it!", "Hive mind!", "Big brain!", "Spot on!"]) : pickOne(["Not quite!", "So close!", "The hive disagrees!", "Nope!"])}</div>
        ${q.source_url && !q.sample ? `<p class="source"><a href="${esc(q.source_url)}" target="_blank" rel="noopener nofollow">See the original ↗</a></p>` : ""}
        <div class="next-row"><button class="btn" id="next">${nextLabel}</button>${extraButtons || ""}</div>`;
      document.getElementById("next").onclick = onNext;
      const stop = document.getElementById("stop"); if (stop) stop.onclick = home;
      document.getElementById("next").scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }
  const pickOne = a => a[Math.floor(Math.random() * a.length)];

  // ---------- Daily ----------
  function playDaily() {
    const qs = todaysQuestions(), d = getDaily(), i = d.answers.length;
    if (i >= ROUNDS) return results();
    round({
      q: qs[i],
      headLeft: `Hivemind #${puzzleNo} · Round ${i + 1}/${ROUNDS}`,
      headRight: dotsHTML(d.answers, i),
      optionSeed: `hm-${day}-${i}`,
      onAnswer: (correct, pick) => {
        const cur = getDaily();
        if (cur.answers.length === i) { cur.answers.push({ id: qs[i].id || null, correct, pick }); S.store.set(DAILY_KEY, cur); }
        if (cur.answers.length >= ROUNDS) recordDailyFinish(cur.answers.filter(a => a.correct).length);
      },
      nextLabel: i + 1 >= ROUNDS ? "See my results" : "Next round →",
      onNext: playDaily
    });
  }

  function results() {
    const d = getDaily(), score = d.answers.filter(a => a.correct).length;
    const st = recordDailyFinish(score), streak = currentStreak(st);
    const grid = d.answers.map(a => a.correct ? "🟩" : "🟥").join("");
    const msg = ["The hive has rejected you. 🐝", "Rough day in the hive.", "Getting the buzz.", "Solid hive instincts.", "Nearly a queen bee!", "QUEEN BEE. Perfect score! 👑"][score];
    const maxD = Math.max(1, ...st.dist);
    app.innerHTML = `
      <section class="results">
        <div class="round-head"><span>Hivemind #${puzzleNo}</span>${dotsHTML(d.answers, -1)}</div>
        <div class="score">${score}/${ROUNDS}</div>
        <div class="grid">${grid}</div>
        <div class="msg">${msg}</div>
        <div class="stack"><button class="btn" id="share">Share my score</button></div>
        <div class="stats">
          <div><b>${st.played}</b><span>Played</span></div>
          <div><b>${st.played ? Math.round(st.dist.reduce((s, n, i) => s + n * i, 0) / st.played * 10) / 10 : 0}</b><span>Avg score</span></div>
          <div><b>${streak}</b><span>Streak</span></div>
          <div><b>${st.maxStreak}</b><span>Best streak</span></div>
        </div>
        <div class="dist">${st.dist.map((n, i) => `<div class="row">${i}<i class="${i === score ? "me" : ""}" style="width:${8 + n / maxD * 85}%">${n}</i></div>`).slice().reverse().join("")}</div>
        <div class="stack">
          ${endlessPool().length ? `<button class="btn secondary" id="endless">Keep playing: Endless mode</button>` : ""}
          <a class="btn ghost" href="../index.html">More games</a>
        </div>
        <div class="countdown">Next Hivemind in<b id="cd">${S.untilMidnight()}</b></div>
      </section>`;
    const text = `Hivemind #${puzzleNo} 🐝 ${score}/${ROUNDS}\n${grid}${streak > 1 ? `\n🔥 ${streak}-day streak` : ""}\n${SITE.siteUrl}/hivemind/`;
    document.getElementById("share").onclick = () => S.share(text);
    const eb = document.getElementById("endless"); if (eb) eb.onclick = () => playEndless();
    clearInterval(window._cd);
    window._cd = setInterval(() => { const el = document.getElementById("cd"); if (!el) return clearInterval(window._cd); el.textContent = S.untilMidnight(); if (S.untilMidnight() === "00:00:00") location.reload(); }, 1000);
  }

  // ---------- Endless ----------
  let seen = new Set(), run = 0;
  function playEndless() {
    const pool = endlessPool();
    let fresh = pool.filter(q => !seen.has(q.id || q.headline));
    if (!fresh.length) { seen = new Set(); fresh = pool; S.toast("You've seen them all! Starting over."); }
    // Pick a random platform that still has fresh questions, then a question from it.
    const platforms = [...new Set(fresh.map(q => q.platform))];
    const plat = platforms[Math.floor(Math.random() * platforms.length)];
    const options = fresh.filter(q => q.platform === plat);
    const q = options[Math.floor(Math.random() * options.length)];
    seen.add(q.id || q.headline);
    const best = S.store.get(BEST_KEY, 0);
    round({
      q,
      headLeft: "Endless mode",
      headRight: `<span>Run ${run} · Best ${best}</span>`,
      optionSeed: null,
      onAnswer: (correct) => {
        run = correct ? run + 1 : 0;
        if (run > S.store.get(BEST_KEY, 0)) S.store.set(BEST_KEY, run);
      },
      nextLabel: "Next →",
      onNext: playEndless,
      extraButtons: `<button class="btn ghost" id="stop">Stop</button>`
    });
  }

  home();
})();
