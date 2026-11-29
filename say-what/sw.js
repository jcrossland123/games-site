/* Say What?: hear a sentence, guess the language */
(async function () {
  const S = window.Shared, SITE = window.SITE, esc = S.esc;
  S.chrome("../");

  const ROUNDS = 5, CHOICES = 4;

  // Languages the game uses. "voices" = which device voices count as a match.
  const LANGS = {
    es:  { name: "Spanish",    flag: "🇪🇸", fam: "romance",  voices: ["es-ES", "es"], fact: "Spanish has more native speakers than any language except Mandarin." },
    pt:  { name: "Portuguese", flag: "🇧🇷", fam: "romance",  voices: ["pt-BR", "pt"], fact: "Brazil has far more Portuguese speakers than Portugal does. Listen for the nasal 'ão' sound." },
    fr:  { name: "French",     flag: "🇫🇷", fam: "romance",  voices: ["fr-FR", "fr"], fact: "French drops a lot of the letters it writes, which gives it that smooth, flowing sound." },
    it:  { name: "Italian",    flag: "🇮🇹", fam: "romance",  voices: ["it-IT", "it"], fact: "Nearly every Italian word ends in a vowel, a handy way to tell it from Spanish." },
    de:  { name: "German",     flag: "🇩🇪", fam: "germanic", voices: ["de-DE", "de"], fact: "German often packs the verb at the very end of the sentence." },
    nl:  { name: "Dutch",      flag: "🇳🇱", fam: "germanic", voices: ["nl-NL", "nl"], fact: "Dutch sits between German and English. Listen for its throaty 'g' sound." },
    pl:  { name: "Polish",     flag: "🇵🇱", fam: "slavic",   voices: ["pl-PL", "pl"], fact: "Polish is full of 'sh' and 'ch' sounds, spelled with combos like 'sz', 'cz' and 'szcz'." },
    ru:  { name: "Russian",    flag: "🇷🇺", fam: "slavic",   voices: ["ru-RU", "ru"], fact: "Russian is written in the Cyrillic alphabet, and the stress can land on any syllable." },
    ja:  { name: "Japanese",   flag: "🇯🇵", fam: "eastasia", voices: ["ja-JP", "ja"], fact: "Japanese syllables almost all end in a vowel or 'n', which gives it an even, steady rhythm." },
    ko:  { name: "Korean",     flag: "🇰🇷", fam: "eastasia", voices: ["ko-KR", "ko"], fact: "Korean's Hangul alphabet was created in the 1440s, under King Sejong." },
    zh:  { name: "Mandarin",   flag: "🇨🇳", fam: "eastasia", voices: ["zh-CN", "cmn"], fact: "Mandarin is tonal: the same syllable can mean different things depending on its pitch." },
    yue: { name: "Cantonese",  flag: "🇭🇰", fam: "eastasia", voices: ["zh-HK", "yue"], fact: "Cantonese, spoken in Hong Kong and southern China, has even more tones than Mandarin." },
    hi:  { name: "Hindi",      flag: "🇮🇳", fam: "south",    voices: ["hi-IN", "hi"], fact: "Spoken Hindi is very close to Urdu, though the two use different scripts." },
    id:  { name: "Indonesian", flag: "🇮🇩", fam: "south",    voices: ["id-ID", "id", "in-ID"], fact: "Indonesian verbs don't change for past or future. Words like 'kemarin' (yesterday) do that job." },
  };

  const app = document.getElementById("app");
  let raw;
  try { raw = await (await fetch("../data/say-what/sentences.json", { cache: "no-store" })).json(); }
  catch (e) { app.innerHTML = `<div class="card empty"><h2>Couldn't load today's sentences</h2><p>Check your connection and refresh.</p></div>`; return; }
  const items = (raw.sentences || []).filter(s => s && s.approved !== false && LANGS[s.lang] && s.text);

  // ---------- Voices ----------
  const synth = window.speechSynthesis;
  let voices = [];
  const loadVoices = () => { voices = synth ? synth.getVoices() : []; };
  if (synth) { loadVoices(); synth.addEventListener?.("voiceschanged", loadVoices); }
  const norm = t => (t || "").replace("_", "-").toLowerCase();
  function voiceFor(lang) {
    for (const want of LANGS[lang].voices.map(norm)) {
      const exact = voices.filter(v => norm(v.lang) === want);
      const loose = want.includes("-") ? [] : voices.filter(v => norm(v.lang).split("-")[0] === want);
      const list = exact.length ? exact : loose;
      if (lang === "zh") { const ok = list.filter(v => !/hk|yue|canton/i.test(v.lang + v.name)); if (ok.length) return pick(ok); continue; }
      if (list.length) return pick(list);
    }
    return null;
  }
  // Prefer nicer-sounding voices when a device has several.
  const pick = list => list.find(v => /natural|google|premium|enhanced|siri/i.test(v.name)) || list.find(v => v.localService) || list[0];
  function speak(item, rate = .9) {
    if (!synth) return false;
    const v = voiceFor(item.lang); if (!v) return false;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(item.text);
    u.voice = v; u.lang = v.lang; u.rate = rate;
    synth.speak(u);
    return true;
  }
  await new Promise(r => { if (voices.length) return r(); setTimeout(r, 700); }); loadVoices();

  // ---------- Puzzle ----------
  const day = Math.max(0, S.dayNumber()), puzzleNo = day + 1;
  function choicesFor(item, rand) {
    const others = Object.keys(LANGS).filter(l => l !== item.lang);
    const same = S.shuffle(others.filter(l => LANGS[l].fam === LANGS[item.lang].fam), rand).slice(0, 2);
    const rest = S.shuffle(others.filter(l => !same.includes(l)), rand);
    return S.shuffle([item.lang, ...same, ...rest].slice(0, CHOICES), rand);
  }
  function todays() {
    const rand = S.rng(S.hash("sw-" + day));
    const picks = [], langs = new Set(), keys = new Set();
    for (const it of S.shuffle(items, rand)) {
      if (picks.length >= ROUNDS) break;
      if (langs.has(it.lang) || keys.has(it.key)) continue;
      picks.push(it); langs.add(it.lang); keys.add(it.key);
    }
    return picks.map((it, i) => ({ item: it, choices: choicesFor(it, S.rng(S.hash(`sw-${day}-${i}`))) }));
  }

  const STATS = "sw:stats", DAILY = "sw:daily:" + day, BEST = "sw:endless:best";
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
    const hasDaily = todays().length === ROUNDS;
    const missing = Object.keys(LANGS).filter(l => !voiceFor(l));
    app.innerHTML = `
      <section class="sw-title"><h1>Say What?</h1><p>Hear a sentence. Guess the language.</p></section>
      <ol class="howto">
        <li><span class="n">1</span>Press play and listen (turn your sound on 🔊)</li>
        <li><span class="n">2</span>Pick which language you heard</li>
        <li><span class="n">3</span>5 sentences a day. Replay as often as you like</li>
      </ol>
      <div class="stack">
        ${!synth ? `<div class="card empty">Your browser can't read text aloud. Try Chrome, Safari or Edge.</div>`
          : hasDaily ? `<button class="btn" id="daily">${done ? "See today's results" : d.answers.length ? `Continue #${puzzleNo}` : `Play today's #${puzzleNo}`}</button>`
          : `<div class="card empty">Today's sentences aren't ready yet. Check back soon!</div>`}
        ${synth && items.length ? `<button class="btn secondary" id="endless">Endless mode</button>` : ""}
      </div>
      ${streak ? `<p class="streak-line">🔥 ${streak}-day streak</p>` : ""}
      ${synth && missing.length ? `<p class="fine-note warn">Heads up: this device has no voice for ${missing.map(l => LANGS[l].name).join(", ")}. Those rounds will be skipped. Chrome, Safari or Edge on a phone usually has them all.</p>` : ""}
      <p class="fine-note">Sentences are read by your device's built-in voice, so they may sound a little robotic.</p>`;
    const db = document.getElementById("daily"); if (db) db.onclick = () => done ? results() : playDaily();
    const eb = document.getElementById("endless"); if (eb) eb.onclick = playEndless;
  }

  const dots = (answers, cur) => `<div class="dots">${Array.from({ length: ROUNDS }, (_, i) => {
    const a = answers[i]; return `<span class="${a ? (a.skip ? "skip" : a.right ? "ok" : "no") : i === cur ? "now" : ""}"></span>`; }).join("")}</div>`;

  function round({ q, headLeft, headRight, onAnswer, nextLabel, onNext, extra }) {
    const { item, choices } = q, can = !!voiceFor(item.lang);
    app.innerHTML = `
      <div class="round-head"><span>${headLeft}</span>${headRight}</div>
      <p class="ask">Which language is this?</p>
      <div class="player">
        ${can ? `<button class="play" id="play" aria-label="Play the sentence"><span>▶</span></button>
                 <button class="btn ghost-dark slow" id="slow">🐢 Slower</button>`
              : `<div class="card empty">This device has no voice for this round's language, so we'll skip it.</div>`}
      </div>
      <div class="choices">${choices.map(l => `<button class="choice" data-l="${l}" ${can ? "" : "disabled"}><span class="flag">${LANGS[l].flag}</span>${esc(LANGS[l].name)}</button>`).join("")}</div>
      <div id="after"></div>`;
    const btns = [...app.querySelectorAll(".choice")];
    const finish = (picked) => {
      const right = picked === item.lang, skip = !picked;
      btns.forEach(b => { b.disabled = true; if (b.dataset.l === item.lang) b.classList.add("right"); else if (b.dataset.l === picked) b.classList.add("wrong"); });
      onAnswer(right, skip);
      const L = LANGS[item.lang];
      document.getElementById("after").innerHTML = `
        <div class="card reveal">
          <div class="verdict ${skip ? "" : right ? "good" : "bad"}">${skip ? "Skipped" : right ? "Correct!" : "Not quite!"}</div>
          <p class="gap">It was <b>${L.flag} ${esc(L.name)}</b></p>
          <div class="said" lang="${esc(item.lang)}">${esc(item.text)}</div>
          <div class="eng">“${esc(item.english || "")}”</div>
          <div class="fact">${esc(L.fact)}</div>
          <div class="next-row">${can ? `<button class="btn ghost-dark" id="again">🔊 Hear it again</button>` : ""}<button class="btn" id="next">${nextLabel}</button>${extra || ""}</div>
        </div>`;
      document.getElementById("next").onclick = () => { synth && synth.cancel(); onNext(); };
      const ag = document.getElementById("again"); if (ag) ag.onclick = () => speak(item);
      const stop = document.getElementById("stop"); if (stop) stop.onclick = () => { synth && synth.cancel(); home(); };
      document.getElementById("after").scrollIntoView({ behavior: "smooth", block: "start" });
    };
    if (!can) { setTimeout(() => finish(null), 50); return; }
    const playBtn = document.getElementById("play");
    playBtn.onclick = () => { speak(item); playBtn.classList.add("played"); };
    document.getElementById("slow").onclick = () => { speak(item, .65); playBtn.classList.add("played"); };
    btns.forEach(b => b.onclick = () => finish(b.dataset.l));
  }

  function playDaily() {
    const qs = todays(), d = getDaily(), i = d.answers.length;
    if (i >= ROUNDS) return results();
    round({ q: qs[i], headLeft: `Say What? #${puzzleNo} · ${i + 1}/${ROUNDS}`, headRight: dots(d.answers, i),
      onAnswer: (right, skip) => { const cur = getDaily();
        if (cur.answers.length === i) { cur.answers.push({ id: qs[i].item.id, right, skip }); S.store.set(DAILY, cur); }
        if (cur.answers.length >= ROUNDS) finishDaily(cur.answers.filter(x => x.right).length); },
      nextLabel: i + 1 >= ROUNDS ? "See my results" : "Next sentence →", onNext: playDaily });
  }

  function results() {
    const d = getDaily(), score = d.answers.filter(a => a.right).length;
    const st = finishDaily(score), streak = curStreak(st), grid = d.answers.map(a => a.skip ? "⬜" : a.right ? "🟩" : "🟥").join("");
    const msg = ["Lost in translation! 😵", "Pardon? 🤷", "Getting there!", "Well-traveled ears.", "Polyglot vibes!", "Fluent in everything! 🏆"][score];
    app.innerHTML = `
      <section class="results">
        <div class="round-head"><span>Say What? #${puzzleNo}</span>${dots(d.answers, -1)}</div>
        <div class="score">${score}/${ROUNDS}</div><div class="grid">${grid}</div><div class="msg">${msg}</div>
        <div class="stack"><button class="btn" id="share">Share my score</button></div>
        <div class="stats">
          <div><b>${st.played}</b><span>Played</span></div>
          <div><b>${st.played ? Math.round(st.total / st.played * 10) / 10 : 0}</b><span>Avg score</span></div>
          <div><b>${streak}</b><span>Streak</span></div>
          <div><b>${st.best}</b><span>Best</span></div>
        </div>
        <div class="stack"><button class="btn secondary" id="endless">Keep playing: Endless mode</button><a class="btn ghost" href="../index.html">More games</a></div>
        <div class="countdown">Next sentences in<b id="cd">${S.untilMidnight()}</b></div>
      </section>`;
    const text = `Say What? #${puzzleNo} 🗣️ ${score}/${ROUNDS}\n${grid}${streak > 1 ? `\n🔥 ${streak}-day streak` : ""}\n${SITE.siteUrl}/say-what/`;
    document.getElementById("share").onclick = () => S.share(text);
    document.getElementById("endless").onclick = playEndless;
    clearInterval(window._cd);
    window._cd = setInterval(() => { const el = document.getElementById("cd"); if (!el) return clearInterval(window._cd); el.textContent = S.untilMidnight(); }, 1000);
  }

  let run = 0, last = null;
  function playEndless() {
    let pool = items.filter(it => it !== last && voiceFor(it.lang) && (!last || it.lang !== last.lang));
    if (!pool.length) pool = items;
    const item = pool[Math.floor(Math.random() * pool.length)]; last = item;
    round({ q: { item, choices: choicesFor(item, Math.random) }, headLeft: "Endless mode", headRight: `<span>Streak ${run} · Best ${S.store.get(BEST, 0)}</span>`,
      onAnswer: (right, skip) => { if (skip) return; run = right ? run + 1 : 0; if (run > S.store.get(BEST, 0)) S.store.set(BEST, run); },
      nextLabel: "Next →", onNext: playEndless, extra: `<button class="btn ghost-dark" id="stop">Stop</button>` });
  }

  home();
})();
