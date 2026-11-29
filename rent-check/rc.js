/* Rent Check: two homes, tap the one that costs more to rent */
(async function () {
  const S = window.Shared, SITE = window.SITE, esc = S.esc;
  S.chrome("../");

  const ROUNDS = 5;
  const MIN_GAP = 1.15; // the pricier home must cost at least 15% more, so no coin flips

  const app = document.getElementById("app");
  let raw;
  try { raw = await (await fetch("../data/rent-check/homes.json", { cache: "no-store" })).json(); }
  catch (e) { app.innerHTML = `<div class="card empty"><h2>Couldn't load today's homes</h2><p>Check your connection and refresh.</p></div>`; return; }

  const isValid = h => h && h.approved !== false && h.image_url && h.city && Number(h.rent_usd) > 0;
  const homes = (raw.homes || []).filter(isValid);
  const okPair = (a, b) => a.id !== b.id && a.city !== b.city &&
    Math.max(a.rent_usd, b.rent_usd) / Math.min(a.rent_usd, b.rent_usd) >= MIN_GAP;

  const allPairs = [];
  for (let i = 0; i < homes.length; i++) for (let j = i + 1; j < homes.length; j++)
    if (okPair(homes[i], homes[j])) allPairs.push([homes[i], homes[j]]);

  const day = Math.max(0, S.dayNumber()), puzzleNo = day + 1;

  // Same 5 matchups for everyone today. Tries not to repeat a home within the day.
  function todays() {
    if (allPairs.length < ROUNDS) return [];
    const rand = S.rng(S.hash("rc-" + day));
    const pool = S.shuffle(allPairs, rand), used = new Set(), picks = [];
    for (const p of pool) { if (picks.length < ROUNDS && !used.has(p[0].id) && !used.has(p[1].id)) { picks.push(p); used.add(p[0].id); used.add(p[1].id); } }
    for (const p of pool) { if (picks.length < ROUNDS && !picks.includes(p)) picks.push(p); }
    return picks.map((p, i) => (S.rng(S.hash(`rc-${day}-${i}`))() < .5 ? [p[1], p[0]] : p));
  }

  const STATS = "rc:stats", DAILY = "rc:daily:" + day, BEST = "rc:endless:best";
  const getStats = () => S.store.get(STATS, { played: 0, total: 0, streak: 0, maxStreak: 0, best: 0, lastDay: null });
  const getDaily = () => S.store.get(DAILY, { answers: [] });
  const curStreak = st => (st.lastDay === day || st.lastDay === day - 1) ? st.streak : 0;
  function finishDaily(score) {
    const st = getStats(); if (st.lastDay === day) return st;
    st.streak = st.lastDay === day - 1 ? st.streak + 1 : 1; st.maxStreak = Math.max(st.maxStreak, st.streak);
    st.played++; st.total += score; st.best = Math.max(st.best, score); st.lastDay = day;
    S.store.set(STATS, st); return st;
  }

  const money = n => "$" + Math.round(n).toLocaleString("en-US");
  function details(h) {
    const bits = [];
    if (h.size_sqft && h.size_m2) bits.push(`${Number(h.size_sqft).toLocaleString("en-US")} sq ft · ${h.size_m2} m²`);
    return bits.join(" · ");
  }

  // ---------- Screens ----------
  function home() {
    const d = getDaily(), done = d.answers.length >= ROUNDS, streak = curStreak(getStats());
    const hasDaily = todays().length === ROUNDS;
    app.innerHTML = `
      <section class="rc-title"><h1>Rent Check</h1><p>Two homes. Which costs more to rent?</p></section>
      <ol class="howto">
        <li><span class="n">1</span>See two homes from around the world</li>
        <li><span class="n">2</span>Tap the one with the higher monthly rent</li>
        <li><span class="n">3</span>5 matchups a day. Prices are shown in US$</li>
      </ol>
      <div class="stack">
        ${hasDaily ? `<button class="btn" id="daily">${done ? "See today's results" : d.answers.length ? `Continue #${puzzleNo}` : `Play today's #${puzzleNo}`}</button>`
                   : `<div class="card empty">Today's homes aren't ready yet. Check back soon!</div>`}
        ${allPairs.length ? `<button class="btn secondary" id="endless">Endless mode</button>` : ""}
      </div>
      ${streak ? `<p class="streak-line">🔥 ${streak}-day streak</p>` : ""}
      <p class="fine-note">Photos show a typical home of each kind in that city, not an actual listing. Rents are typical monthly rents from public housing data, converted to US dollars.</p>`;
    const db = document.getElementById("daily"); if (db) db.onclick = () => done ? results() : playDaily();
    const eb = document.getElementById("endless"); if (eb) eb.onclick = playEndless;
  }

  const dots = (answers, cur) => `<div class="dots">${Array.from({ length: ROUNDS }, (_, i) => {
    const a = answers[i]; return `<span class="${a ? (a.right ? "ok" : "no") : i === cur ? "now" : ""}"></span>`; }).join("")}</div>`;

  function homeCard(h, side) {
    const info = details(h);
    return `
      <button class="home" data-side="${side}" aria-label="${esc(h.type)} in ${esc(h.city)}">
        <div class="pic"><img src="${esc(h.image_url)}" alt="" referrerpolicy="no-referrer" loading="eager"></div>
        <div class="meta">
          <div class="city">${esc(h.city)}</div>
          <div class="country">${esc(h.country)}</div>
          <div class="type">${esc(h.type)}</div>
          ${info ? `<div class="size">${esc(info)}</div>` : ""}
          <div class="price" hidden></div>
        </div>
      </button>`;
  }

  function round({ pair, headLeft, headRight, onAnswer, nextLabel, onNext, extra }) {
    const [a, b] = pair;
    app.innerHTML = `
      <div class="round-head"><span>${headLeft}</span>${headRight}</div>
      <p class="ask">Which costs more to rent each month?</p>
      <div class="versus">${homeCard(a, 0)}<div class="vs">VS</div>${homeCard(b, 1)}</div>
      <div id="after"></div>`;
    const cards = [...app.querySelectorAll(".home")];
    cards.forEach(card => card.onclick = () => {
      if (app.querySelector(".home.picked")) return;
      const pick = +card.dataset.side, win = a.rent_usd > b.rent_usd ? 0 : 1, right = pick === win;
      cards.forEach((c, i) => {
        const h = pair[i];
        c.disabled = true; c.classList.add(i === win ? "winner" : "loser");
        if (i === pick) c.classList.add("picked");
        const pr = c.querySelector(".price"); pr.hidden = false;
        pr.innerHTML = `<b>${money(h.rent_usd)}</b>/mo${/^\$/.test(h.rent_local || "") ? "" : `<span>${esc(h.rent_local)}</span>`}`;
      });
      onAnswer(right);
      const lo = Math.min(a.rent_usd, b.rent_usd), hi = Math.max(a.rent_usd, b.rent_usd);
      const times = hi / lo, gap = times >= 1.95 ? `${times.toFixed(1)}× the price` : `${Math.round((times - 1) * 100)}% more`;
      document.getElementById("after").innerHTML = `
        <div class="card reveal">
          <div class="verdict ${right ? "good" : "bad"}">${right ? "Correct!" : "Not quite!"}</div>
          <p class="gap">${esc(pair[win].city)} costs ${gap}.</p>
          ${pair.map(h => `<div class="fact"><span>${esc(h.city)}</span> ${esc(h.fact || "")}
            <div class="src">Rent: ${h.source_url ? `<a href="${esc(h.source_url)}" target="_blank" rel="noopener nofollow">${esc(h.source)}</a>` : esc(h.source || "")}
            · ${h.credit_url ? `<a href="${esc(h.credit_url)}" target="_blank" rel="noopener nofollow">${esc(h.credit)}</a>` : esc(h.credit || "")}</div></div>`).join("")}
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
    round({ pair: ps[i], headLeft: `Rent Check #${puzzleNo} · ${i + 1}/${ROUNDS}`, headRight: dots(d.answers, i),
      onAnswer: right => { const cur = getDaily();
        if (cur.answers.length === i) { cur.answers.push({ a: ps[i][0].id, b: ps[i][1].id, right }); S.store.set(DAILY, cur); }
        if (cur.answers.length >= ROUNDS) finishDaily(cur.answers.filter(x => x.right).length); },
      nextLabel: i + 1 >= ROUNDS ? "See my results" : "Next matchup →", onNext: playDaily });
  }

  function results() {
    const d = getDaily(), score = d.answers.filter(a => a.right).length;
    const st = finishDaily(score), streak = curStreak(st), grid = d.answers.map(a => a.right ? "🟩" : "🟥").join("");
    const msg = ["Rent shock! 😱", "The market got you.", "Window shopping.", "Solid instincts.", "Property pro!", "Landlord-level genius! 🏆"][score];
    app.innerHTML = `
      <section class="results">
        <div class="round-head"><span>Rent Check #${puzzleNo}</span>${dots(d.answers, -1)}</div>
        <div class="score">${score}/${ROUNDS}</div><div class="grid">${grid}</div><div class="msg">${msg}</div>
        <div class="stack"><button class="btn" id="share">Share my score</button></div>
        <div class="stats">
          <div><b>${st.played}</b><span>Played</span></div>
          <div><b>${st.played ? Math.round(st.total / st.played * 10) / 10 : 0}</b><span>Avg score</span></div>
          <div><b>${streak}</b><span>Streak</span></div>
          <div><b>${st.best}</b><span>Best</span></div>
        </div>
        <div class="stack"><button class="btn secondary" id="endless">Keep playing: Endless mode</button><a class="btn ghost" href="../index.html">More games</a></div>
        <div class="countdown">Next homes in<b id="cd">${S.untilMidnight()}</b></div>
      </section>`;
    const text = `Rent Check #${puzzleNo} 🏠 ${score}/${ROUNDS}\n${grid}${streak > 1 ? `\n🔥 ${streak}-day streak` : ""}\n${SITE.siteUrl}/rent-check/`;
    document.getElementById("share").onclick = () => S.share(text);
    document.getElementById("endless").onclick = playEndless;
    clearInterval(window._cd);
    window._cd = setInterval(() => { const el = document.getElementById("cd"); if (!el) return clearInterval(window._cd); el.textContent = S.untilMidnight(); }, 1000);
  }

  let run = 0, last = null;
  function playEndless() {
    let options = allPairs.filter(p => p !== last);
    if (!options.length) options = allPairs;
    const p = options[Math.floor(Math.random() * options.length)]; last = p;
    const pair = Math.random() < .5 ? [p[1], p[0]] : p;
    round({ pair, headLeft: "Endless mode", headRight: `<span>Streak ${run} · Best ${S.store.get(BEST, 0)}</span>`,
      onAnswer: right => { run = right ? run + 1 : 0; if (run > S.store.get(BEST, 0)) S.store.set(BEST, run); },
      nextLabel: "Next →", onNext: playEndless, extra: `<button class="btn ghost-dark" id="stop">Stop</button>` });
  }

  home();
})();
