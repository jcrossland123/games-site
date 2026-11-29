/* Where in the World: guess the country from an everyday photo */
(async function () {
  const S = window.Shared, SITE = window.SITE, esc = S.esc;
  S.chrome("../");

  const ROUNDS = 5, ZOOMS = [3.2, 1.8, 1];   // zoom level for each hint step
  // Countries used for the wrong answers. Add more any time.
  const COUNTRIES = ["Argentina","Australia","Austria","Belgium","Brazil","Canada","Chile","China","Colombia","Croatia","Cuba","Czechia","Denmark","Egypt","Estonia","Ethiopia","Finland","France","Germany","Ghana","Greece","Hungary","Iceland","India","Indonesia","Ireland","Israel","Italy","Japan","Jordan","Kenya","Malaysia","Mexico","Morocco","Nepal","Netherlands","New Zealand","Nigeria","Norway","Peru","Philippines","Poland","Portugal","Romania","Russia","Scotland","Senegal","Singapore","South Africa","South Korea","Spain","Sri Lanka","Sweden","Switzerland","Taiwan","Tanzania","Thailand","Turkey","Uganda","Ukraine","United Kingdom","United States","Uruguay","Vietnam"];

  // Dot-grid world map (land = 1). Generated from Natural Earth data.
  const MAP = {"W": 90, "H": 38, "LAT0": 78, "LAT1": -56, "rows": ["0002d80fff00000c0380000", "0002fd81fe0000227ff8800", "0fdeecb0fe007c0bfffffec", "dffffe30e180fdffffffffc", "0ffffc604003bfffffffff8", "023ffc7800029fffffff040", "000fff7c00083ffffffe080", "0007fffe000bffffffff800", "0003fffb000fffffffff800", "0003fff8000775bffffe800", "0003ffe00018bf9ffff8000", "0003ffc00018afbffff0000", "0001ff80001f03ffffe2000", "00007f80001fffffffe0000", "00007880003ffbbfffe0000", "00007800007ffdf3ffc0000", "00001a00007ffde1ce80000", "00000e00007ffec18710000", "00000100007fff008300000", "0000003c003fffc08128000", "0000003f003bff800220000", "0000007f0001ff000060000", "0000007fc001fe0002d2000", "0000007ff000fe000001800", "0000007ff000fe000061800", "0000003ff000fe000000800", "0000003fe000fe40000e800", "0000001fe000fc80001fc00", "0000001fe0007c80007fe00", "0000001f80007800007fe00", "0000001f80007800003fe00", "0000001f000030000031e00", "0000001e000000000000e00", "00000018000000000000000", "00000018000000000000010", "00000038000000000000000", "00000030000000000000000", "00000010000000000000000"]};

  const app = document.getElementById("app");
  let raw;
  try { raw = await (await fetch("../data/where-in-the-world/photos.json", { cache: "no-store" })).json(); }
  catch (e) { app.innerHTML = `<div class="card empty"><h2>Couldn't load today's photos</h2><p>Check your connection and refresh.</p></div>`; return; }

  const isValid = p => p && p.approved !== false && p.image_url && p.country && Number.isFinite(+p.lat) && Number.isFinite(+p.lon);
  const photos = (raw.photos || []).filter(isValid);
  const dailies = photos.filter(p => p.mode !== "practice");
  const day = Math.max(0, S.dayNumber()), puzzleNo = day + 1;
  const todays = () => dailies.length < ROUNDS ? [] : Array.from({ length: ROUNDS }, (_, i) => dailies[(day * ROUNDS + i) % dailies.length]);
  const endlessPool = () => {
    const used = Math.min(dailies.length, day * ROUNDS), today = new Set(todays().map(p => p.id));
    return photos.filter(p => p.mode === "practice").concat(dailies.slice(0, used).filter(p => !today.has(p.id)));
  };

  const STATS = "wiw:stats", DAILY = "wiw:daily:" + day, BEST = "wiw:endless:best";
  const getStats = () => S.store.get(STATS, { played: 0, total: 0, streak: 0, maxStreak: 0, best: 0, lastDay: null });
  const getDaily = () => S.store.get(DAILY, { answers: [] });
  const curStreak = st => (st.lastDay === day || st.lastDay === day - 1) ? st.streak : 0;
  function finishDaily(score) {
    const st = getStats(); if (st.lastDay === day) return st;
    st.streak = st.lastDay === day - 1 ? st.streak + 1 : 1; st.maxStreak = Math.max(st.maxStreak, st.streak);
    st.played++; st.total += score; st.best = Math.max(st.best, score); st.lastDay = day;
    S.store.set(STATS, st); return st;
  }

  function options(p, seed) {
    const rand = seed != null ? S.rng(S.hash(seed)) : Math.random;
    const wrong = S.shuffle(COUNTRIES.filter(c => c !== p.country), rand).slice(0, 3);
    return S.shuffle([p.country, ...wrong], rand);
  }

  function mapSVG(lat, lon) {
    const { W, H, LAT0, LAT1, rows } = MAP; let dots = "";
    rows.forEach((hex, y) => { [...hex].forEach((h, i) => { const bits = parseInt(h, 16).toString(2).padStart(4, "0");
      [...bits].forEach((b, k) => { const x = i * 4 + k; if (b === "1" && x < W) dots += `<circle cx="${x + .5}" cy="${y + .5}" r=".34"/>`; }); }); });
    const px = (+lon + 180) / 360 * W, py = Math.min(H - .5, Math.max(.5, (LAT0 - lat) / (LAT0 - LAT1) * H));
    return `<svg class="worldmap" viewBox="0 0 ${W} ${H}" role="img" aria-label="Map showing the location"><g fill="#C9C6E6">${dots}</g>
      <circle cx="${px}" cy="${py}" r="2.4" fill="rgba(229,56,59,.25)"/><circle cx="${px}" cy="${py}" r="1.1" fill="#E5383B" stroke="#fff" stroke-width=".35"/></svg>`;
  }

  // ---------- Screens ----------
  function home() {
    const d = getDaily(), done = d.answers.length >= ROUNDS, streak = curStreak(getStats());
    const hasDaily = todays().length === ROUNDS, hasEndless = endlessPool().length > 0;
    app.innerHTML = `
      <section class="wiw-title"><h1>Where in the World</h1><p>One everyday photo. Somewhere on Earth. Where is it?</p></section>
      <ol class="howto">
        <li><span class="n">1</span>Look closely at a cropped photo</li>
        <li><span class="n">2</span>Guess the country, or zoom out for more clues</li>
        <li><span class="n">3</span>3 points with no zoom, 2 after one, 1 after two</li>
      </ol>
      <div class="stack">
        ${hasDaily ? `<button class="btn" id="daily">${done ? "See today's results" : d.answers.length ? `Continue #${puzzleNo}` : `Play today's #${puzzleNo}`}</button>`
                   : `<div class="card empty">Today's photos aren't ready yet. Check back soon!</div>`}
        ${hasEndless ? `<button class="btn secondary" id="endless">Endless mode</button>` : ""}
      </div>
      ${streak ? `<p class="streak-line">🔥 ${streak}-day streak</p>` : ""}`;
    const db = document.getElementById("daily"); if (db) db.onclick = () => done ? results() : playDaily();
    const eb = document.getElementById("endless"); if (eb) eb.onclick = playEndless;
  }

  const dots = (answers, cur) => `<div class="dots">${Array.from({ length: ROUNDS }, (_, i) => {
    const a = answers[i]; return `<span class="${a ? "p" + a.points : i === cur ? "now" : ""}"></span>`; }).join("")}</div>`;

  function round({ p, headLeft, headRight, seed, onAnswer, nextLabel, onNext, extra }) {
    let zoom = 0;
    const opts = options(p, seed);
    app.innerHTML = `
      <div class="round-head"><span>${headLeft}</span>${headRight}</div>
      <div class="photo-card">
        <div class="photo" id="photo">
          <img id="img" alt="Mystery location" referrerpolicy="no-referrer" src="${esc(p.image_url)}" style="transform-origin:${+p.focus_x || 50}% ${+p.focus_y || 50}%; transform:scale(${ZOOMS[0]})">
          <div class="loading" id="loading">Loading photo…</div>
        </div>
        <div class="photo-bar">
          <span class="pts" id="pts">Worth <b>3</b> points</span>
          <button class="btn small ghost-dark" id="zoom">🔍 Zoom out</button>
        </div>
      </div>
      ${p.sample ? '<p class="sample-note">Sample stand-in image, not a real photo</p>' : ""}
      <div class="choices" id="choices">${opts.map(c => `<button class="choice" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>
      <div id="after"></div>`;
    const img = document.getElementById("img"), zb = document.getElementById("zoom");
    img.onload = () => document.getElementById("loading").remove();
    img.onerror = () => { const l = document.getElementById("loading"); if (l) l.textContent = "This photo couldn't load."; };
    const setZoom = z => { zoom = z; img.style.transform = `scale(${ZOOMS[z]})`;
      document.getElementById("pts").innerHTML = `Worth <b>${3 - z}</b> point${3 - z === 1 ? "" : "s"}`;
      if (z >= ZOOMS.length - 1) { zb.disabled = true; zb.textContent = "Fully zoomed out"; } };
    zb.onclick = () => setZoom(Math.min(zoom + 1, ZOOMS.length - 1));
    app.querySelectorAll(".choice").forEach(btn => btn.onclick = () => {
      const pick = btn.dataset.c, correct = pick === p.country, points = correct ? 3 - zoom : 0;
      app.querySelectorAll(".choice").forEach(b => { b.disabled = true;
        if (b.dataset.c === p.country) b.classList.add("right"); else if (b === btn) b.classList.add("wrong"); });
      img.style.transform = "scale(1)"; zb.remove();
      document.getElementById("pts").innerHTML = correct ? `+${points} point${points === 1 ? "" : "s"}` : "0 points";
      onAnswer(points, pick);
      document.getElementById("after").innerHTML = `
        <div class="card reveal">
          <div class="verdict ${correct ? "good" : "bad"}">${correct ? ["", "Got there!", "Nice eye!", "Spot on!"][points] : "Not quite!"}</div>
          <div class="where"><b>${esc(p.place ? p.place + ", " : "")}${esc(p.country)}</b></div>
          ${mapSVG(+p.lat, +p.lon)}
          ${p.clue ? `<p class="clue"><span>Clue:</span> ${esc(p.clue)}</p>` : ""}
          ${p.credit ? `<p class="credit">${p.credit_url ? `<a href="${esc(p.credit_url)}" target="_blank" rel="noopener nofollow">${esc(p.credit)}</a>` : esc(p.credit)}</p>` : ""}
          <div class="next-row"><button class="btn" id="next">${nextLabel}</button>${extra || ""}</div>
        </div>`;
      document.getElementById("next").onclick = onNext;
      const stop = document.getElementById("stop"); if (stop) stop.onclick = home;
      document.getElementById("after").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function playDaily() {
    const qs = todays(), d = getDaily(), i = d.answers.length;
    if (i >= ROUNDS) return results();
    round({ p: qs[i], headLeft: `Where #${puzzleNo} · Photo ${i + 1}/${ROUNDS}`, headRight: dots(d.answers, i), seed: `wiw-${day}-${i}`,
      onAnswer: (points, pick) => { const cur = getDaily();
        if (cur.answers.length === i) { cur.answers.push({ id: qs[i].id, points, pick }); S.store.set(DAILY, cur); }
        if (cur.answers.length >= ROUNDS) finishDaily(cur.answers.reduce((s, a) => s + a.points, 0)); },
      nextLabel: i + 1 >= ROUNDS ? "See my results" : "Next photo →", onNext: playDaily });
  }

  const SQ = ["🟥", "🟧", "🟨", "🟩"];
  function results() {
    const d = getDaily(), score = d.answers.reduce((s, a) => s + a.points, 0), max = ROUNDS * 3;
    const st = finishDaily(score), streak = curStreak(st), grid = d.answers.map(a => SQ[a.points]).join("");
    const msg = score >= 13 ? "World traveler! 🌍" : score >= 10 ? "Seasoned explorer." : score >= 6 ? "Decent sense of direction." : score >= 3 ? "Got a bit lost." : "Maybe check a map. 🗺️";
    app.innerHTML = `
      <section class="results">
        <div class="round-head"><span>Where in the World #${puzzleNo}</span>${dots(d.answers, -1)}</div>
        <div class="score">${score}/${max}</div><div class="grid">${grid}</div><div class="msg">${msg}</div>
        <div class="stack"><button class="btn" id="share">Share my score</button></div>
        <div class="stats">
          <div><b>${st.played}</b><span>Played</span></div>
          <div><b>${st.played ? Math.round(st.total / st.played * 10) / 10 : 0}</b><span>Avg score</span></div>
          <div><b>${streak}</b><span>Streak</span></div>
          <div><b>${st.best}</b><span>Best</span></div>
        </div>
        <p class="legend">🟩 3 pts · 🟨 2 · 🟧 1 · 🟥 0</p>
        <div class="stack">${endlessPool().length ? `<button class="btn secondary" id="endless">Keep playing: Endless mode</button>` : ""}<a class="btn ghost" href="../index.html">More games</a></div>
        <div class="countdown">Next photos in<b id="cd">${S.untilMidnight()}</b></div>
      </section>`;
    const text = `Where in the World #${puzzleNo} 🌍 ${score}/${max}\n${grid}${streak > 1 ? `\n🔥 ${streak}-day streak` : ""}\n${SITE.siteUrl}/where-in-the-world/`;
    document.getElementById("share").onclick = () => S.share(text);
    const eb = document.getElementById("endless"); if (eb) eb.onclick = playEndless;
    clearInterval(window._cd);
    window._cd = setInterval(() => { const el = document.getElementById("cd"); if (!el) return clearInterval(window._cd); el.textContent = S.untilMidnight(); }, 1000);
  }

  let seen = new Set(), run = 0;
  function playEndless() {
    const pool = endlessPool(); let fresh = pool.filter(p => !seen.has(p.id));
    if (!fresh.length) { seen = new Set(); fresh = pool; S.toast("You've seen them all! Starting over."); }
    const p = fresh[Math.floor(Math.random() * fresh.length)]; seen.add(p.id);
    round({ p, headLeft: "Endless mode", headRight: `<span>Run ${run} · Best ${S.store.get(BEST, 0)}</span>`, seed: null,
      onAnswer: points => { run = points ? run + 1 : 0; if (run > S.store.get(BEST, 0)) S.store.set(BEST, run); },
      nextLabel: "Next →", onNext: playEndless, extra: `<button class="btn ghost-dark" id="stop">Stop</button>` });
  }

  home();
})();
