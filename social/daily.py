"""Make today's Good Guess Games social video + caption.
Usage: python3 social/daily.py [YYYY-MM-DD]   (default: today, New York time)
Writes /tmp/ggg/out/<date>.mp4 and <date>.txt, prints a JSON summary.
Say What?, Rent Check and Where in the World videos don't show the answer; the next day's caption does.
Schedule up to 2026-12-06: Mon/Fri Say What?, Tue/Sun Daily Dash, Wed/Sat Where in the World, Thu Rent Check.
From 2026-12-07, PER_DAY videos a day (slot 1 ~8am, slot 2 ~5pm), cycling through all 7 games in ROTATION order.
Usage from then: python3 social/daily.py YYYY-MM-DD SLOT   -> /tmp/ggg/out/<date>-<slot>.mp4 / .txt
Each caption gives the answer to the post just before it ("answer in the next post").
Nothing here needs state: what to post is worked out from the date.
"""
import os, sys, json, random, subprocess, datetime
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
CACHE = os.environ.get("GGG_CACHE", "/tmp/ggg"); OUT = CACHE + "/out"
START = datetime.date(2026, 11, 30)          # first post (a Monday)
OLD_GAME = {0: "sw", 1: "dd", 2: "wiw", 3: "rc", 4: "sw", 5: "wiw", 6: "dd"}   # weekday -> game (Mon=0)
SWITCH = datetime.date(2026, 12, 7)
ROTATION = ["sw", "dd", "wiw", "rc", "hmy", "wcf", "hv"]   # from SWITCH, posts cycle through these in order
PER_DAY = 2                                               # videos a day from SWITCH
def games_on(d):
    """Games posted on day d, in slot order."""
    if d < START: return []
    if d < SWITCH: g = OLD_GAME.get(d.weekday()); return [g] if g else []
    k0 = (d - SWITCH).days * PER_DAY
    return [ROTATION[(k0 + i) % len(ROTATION)] for i in range(PER_DAY)]
def posts_before(day, slot):
    """All (day, slot, game) posted before this one, oldest first."""
    out, d = [], START
    while d <= day:
        for i, g in enumerate(games_on(d), 1):
            if (d, i) < (day, slot): out.append((d, i, g))
        d += datetime.timedelta(1)
    return out
def out_name(day, slot): return f"{day}" if day < SWITCH else f"{day}-{slot}"
SW_LANGS = ["es", "pt", "fr", "it", "hi"]    # languages with a good offline voice
UA = "GoodGuessGames/1.0 (hello@goodguessgames.com)"

def load(p): return json.load(open(os.path.join(ROOT, p)))

def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 5000: return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(["curl", "-sfL", "-A", UA, "-o", path, url.split("?")[0]], check=True, timeout=90)

def spread(items, key, seed):
    """Deterministic shuffle that avoids the same key twice in a row where possible."""
    rnd = random.Random(seed); items = items[:]; rnd.shuffle(items); out = []
    while items:
        i = next((j for j, x in enumerate(items) if not out or key(x) != key(out[-1])), 0)
        out.append(items.pop(i))
    return out

SW_NAMES = {"es": "Spanish", "pt": "Portuguese", "fr": "French", "it": "Italian", "hi": "Hindi", "ja": "Japanese", "zh": "Mandarin"}
NO_REVEAL_FROM = datetime.date(2026, 12, 1)   # SW/RC/WIW videos from here on don't show the answer; the next post's caption does
                                              # (Daily Dash still reveals its answers on screen.) Set GGG_REVEAL=1 for the old style.

def wcf_lead(name):
    """First letter for alliteration (Play-Doh vs Pluto). Skips 'The', 'first', 'modern'... like the game does."""
    import re
    n = re.sub(r"^(the|a|an)\s+", "", name, flags=re.I); n = re.sub(r"^(first|modern|original|oldest)\s+", "", n, flags=re.I)
    m = re.search(r"[A-Za-z]", n); return m.group(0).upper() if m else ""

def wcf_pairs(seed, allit_only=False):
    I = [x for x in load("data/which-came-first/items.json")["items"] if x.get("approved") is not False]
    def okp(a, b):
        if a["year"] == b["year"]: return False
        gap = abs(a["year"] - b["year"]); age = 2026 - min(a["year"], b["year"])
        if (a.get("circa") or b.get("circa")) and gap < max(15, .1 * age): return False
        return gap <= max(30, .3 * age)
    P = [(a, b) for i, a in enumerate(I) for b in I[i + 1:] if okp(a, b)]
    if allit_only: P = [p for p in P if wcf_lead(p[0]["name"]) == wcf_lead(p[1]["name"])] or P
    return spread(P, lambda p: p[0]["category"], seed)

def plan(day, slot=1):
    """What to post on `day` in `slot` (no rendering). None if nothing then. `answer` is None for Daily Dash."""
    gs = games_on(day)
    if slot < 1 or slot > len(gs): return None
    game = gs[slot - 1]
    prior = posts_before(day, slot)
    post_no = 1 + len(prior)
    n = sum(1 for p in prior if p[2] == game)          # how many of this game posted before
    r = {"game": game, "post": post_no, "answer": None}
    if game == "sw":
        S = [s for s in load("data/say-what/sentences.json")["sentences"] if s.get("approved") and s["lang"] in SW_LANGS]
        s = spread(S, lambda s: s["lang"], "sw-social")[n % len(S)]
        r.update(s=s, answer=f"Say What? — it was {SW_NAMES[s['lang']]} (\"{s['english']}\")")
    elif game == "rc":
        H = [h for h in load("data/rent-check/homes.json")["homes"] if h.get("approved")]
        pairs = [(a, b) for i, a in enumerate(H) for b in H[i + 1:]
                 if a["city"] != b["city"] and max(a["rent_usd"], b["rent_usd"]) / min(a["rent_usd"], b["rent_usd"]) <= 1.6]
        pairs = spread(pairs, lambda p: p[0]["id"], "rc-social")
        a, b = pairs[n % len(pairs)]
        if random.Random(f"{a['id']}{b['id']}").random() < .5: a, b = b, a
        w = "A" if a["rent_usd"] > b["rent_usd"] else "B"
        r.update(a=a, b=b, answer=f"Rent Check — {w} costs more! {a['city']} ${a['rent_usd']:,}/mo vs {b['city']} ${b['rent_usd']:,}/mo")
    elif game == "wiw":
        P = [p for p in load("data/where-in-the-world/photos.json")["photos"] if p.get("approved") and not p.get("sample")]
        p = spread(P, lambda p: p["country"], "wiw-social")[n % len(P)]
        place = f"{p['place']}, {p['country']}" if p["place"] != p["country"] else p["country"]
        r.update(p=p, answer=f"Where in the World — it was {place}")
    elif game == "hv":
        # One question from YESTERDAY's Hivemind (never today's), so the video can't spoil the game.
        def ok(q):
            c = q.get("comments") or []
            if q.get("approved") is False or not q.get("headline") or len(c) != 4: return False
            lk = sorted((x["likes"] for x in c), reverse=True); return lk[0] > lk[1]
        D = [q for q in load("data/hivemind/questions.json")["questions"] if ok(q) and q.get("mode") != "practice"]
        prev = max(0, (day - datetime.date(2026, 11, 29)).days - 1)
        cand = [D[(prev * 5 + i) % len(D)] for i in range(5)]
        cand.sort(key=lambda q: (sum(len(c["text"]) for c in q["comments"]) > 420, random.Random(f"hv-{day}-{q['id']}").random()))
        q = cand[0]; cs = q["comments"][:]; random.Random(q["id"] + "-video").shuffle(cs)
        w = max(range(4), key=lambda i: cs[i]["likes"]); top = cs[w]["text"]
        top = top if len(top) <= 70 else top[:67].rsplit(" ", 1)[0] + "…"
        r.update(q=q, answer=f"Hivemind — it was {'ABCD'[w]}: \"{top}\" ({cs[w]['likes']:,} likes)")
    elif game == "hmy":
        # One question from YESTERDAY's How Many?.
        Q = [q for q in load("data/how-many/questions.json")["questions"] if q.get("approved") is not False and q.get("mode") != "practice"]
        prev = max(0, (day - datetime.date(2026, 11, 30)).days - 1)
        cand = [Q[(prev * 5 + i) % len(Q)] for i in range(5)]
        q = random.Random(f"hmy-{day}").choice(cand)
        a = float(q["answer"]); txt = f"{a:,.0f}" if a == int(a) else f"{a:,.1f}"
        r.update(q=q, answer=f"How Many? — {'about ' if q.get('approx') else ''}{txt}{' ' + q['unit'] if q.get('unit') else ''}")
    elif game == "wcf":
        pairs = wcf_pairs("wcf-social", allit_only=True)      # alliterative matchups only (Jeremy loves them)
        a, b = pairs[n % len(pairs)]
        if random.Random(f"{a['id']}{b['id']}").random() < .5: a, b = b, a
        def yr(x): y = x["year"]; return ("c. " if x.get("circa") else "") + (f"{-y} BC" if y < 0 else str(y))
        w, l = (a, b) if a["year"] < b["year"] else (b, a)
        r.update(a=a, b=b, answer=f"Which Came First? — {'A' if w is a else 'B'}! {w['name']} ({yr(w)}) came before {l['name']} ({yr(l)})")
    return r

def main():
    tz = ZoneInfo("America/New_York")
    day = datetime.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else datetime.datetime.now(tz).date()
    slot = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    pk = plan(day, slot)
    if not pk:
        print(json.dumps({"date": str(day), "slot": slot, "game": None, "note": "No post in this slot."})); return
    game, post_no = pk["game"], pk["post"]
    prior = posts_before(day, slot)
    last = plan(prior[-1][0], prior[-1][1]) if prior and prior[-1][0] >= NO_REVEAL_FROM else None
    name = out_name(day, slot)
    os.makedirs(OUT, exist_ok=True); out = f"{OUT}/{name}.mp4"
    env = dict(os.environ, GGG_ROOT=ROOT, GGG_CACHE=CACHE)
    if day < NO_REVEAL_FROM: env["GGG_REVEAL"] = "1"
    tags_end = "\n\nPlay free every day at goodguessgames.com (link in bio)"
    if last and last["answer"]: tags_end = f"\n\n✅ {'Yesterday' if day < SWITCH else 'Last post'}'s answer: {last['answer']}" + tags_end
    tease = "" if env.get("GGG_REVEAL") == "1" else " — answer in the next post!"

    if game == "sw":
        s = pk["s"]
        r = subprocess.run(["python3", HERE + "/make_sw.py", s["id"], out, str(post_no)], env=env, capture_output=True, text=True, check=True)
        info = json.loads(r.stdout.strip().splitlines()[-1])
        caption = ("Can you guess the language? 🗣️ Comment A, B, C or D" + (tease or " before the answer pops up!") + tags_end +
                   "\n\n#guessthelanguage #languages #languagelearning #quiz #polyglot #trivia")
        detail = f"Say What? — {info['lang']}: \"{s['text']}\""
    elif game == "dd":
        # 3 questions from YESTERDAY's Daily Dash, so we never spoil today's leaderboard.
        Qd = load("data/daily-dash/questions.json"); per = Qd.get("per_day", 30)
        pool = [q for q in Qd["questions"] if q.get("approved", True) and len(q.get("wrong", [])) == 3]
        dash_day = (day - datetime.date(2026, 11, 30)).days            # 0 = Daily Dash #1
        prev = max(0, dash_day - 1)
        cand = [pool[(prev * per + k) % len(pool)] for k in range(per)]
        rnd = random.Random(f"dd-social-{day}"); rnd.shuffle(cand); pick, cats = [], set()
        for q in cand:
            if q["category"] not in cats and len(q["question"]) <= 90 and max(len(o) for o in [q["answer"]] + q["wrong"]) <= 26:
                pick.append(q); cats.add(q["category"])
            if len(pick) == 3: break
        r = subprocess.run(["python3", HERE + "/make_dd.py", ",".join(q["id"] for q in pick), out, str(post_no)], env=env, capture_output=True, text=True, check=True)
        caption = (f"3 questions from yesterday's Daily Dash ⚡ How many did you get? Comment your score!" + tags_end +
                   "\n\nThe real game: 60 seconds, +2 right, −1 wrong, one try a day, and a leaderboard." +
                   "\n\n#trivia #quiz #generalknowledge #triviachallenge #brainteaser #dailygame")
        detail = f"Daily Dash — 3 questions from Dash #{prev + 1}: " + " / ".join(q["question"] for q in pick)
    elif game == "rc":
        a, b = pk["a"], pk["b"]
        for h in (a, b): fetch(h["image_url"], f"{CACHE}/rc/{h['id']}.jpg")
        r = subprocess.run(["python3", HERE + "/make_rc.py", a["id"], b["id"], out, str(post_no)], env=env, capture_output=True, text=True, check=True)
        caption = ("Which costs more to rent? 🏠 Comment A or B" + (tease or "!") + tags_end +
                   f"\n\nRent data: {a['source']}; {b['source']}.\n{a['credit']} / {b['credit']}" +
                   "\n\n#rent #realestate #housing #quiz #guessthecost #trivia")
        detail = f"Rent Check — {a['city']} vs {b['city']}"
    elif game == "hv":
        q = pk["q"]
        r = subprocess.run(["python3", HERE + "/make_hv.py", q["id"], out, str(post_no)], env=env, capture_output=True, text=True, check=True)
        caption = ("Which comment got the most likes? 🐝 Comment A, B, C or D" + (tease or "!") + tags_end +
                   f"\n\nReal headline, real comments ({q.get('platform', 'news')})." +
                   "\n\n#hivemind #comments #guess #quiz #trivia #internet")
        detail = f"Hivemind — {q['headline']}"
    elif game == "hmy":
        q = pk["q"]
        r = subprocess.run(["python3", HERE + "/make_hmy.py", q["id"], out, str(post_no)], env=env, capture_output=True, text=True, check=True)
        caption = (f"{q['question']} 🔢 Comment your guess" + (tease or "!") + tags_end +
                   "\n\n#howmany #guess #estimation #quiz #trivia #funfacts")
        detail = f"How Many? — {q['question']}"
    elif game == "wcf":
        a, b = pk["a"], pk["b"]
        r = subprocess.run(["python3", HERE + "/make_wcf.py", a["id"], b["id"], out, str(post_no)], env=env, capture_output=True, text=True, check=True)
        caption = (f"Which came first? ⏳ A: {a['name']} or B: {b['name']}? Comment A or B" + (tease or "!") + tags_end +
                   "\n\n#history #whichcamefirst #quiz #trivia #funfacts #didyouknow")
        detail = f"Which Came First? — {a['name']} vs {b['name']}"
    else:
        p = pk["p"]
        fetch(p["image_url"], f"{CACHE}/wiw/{p['id']}.jpg")
        r = subprocess.run(["python3", HERE + "/make_wiw.py", p["id"], out, str(post_no)], env=env, capture_output=True, text=True, check=True)
        caption = ("Where in the world was this photo taken? 🌍 Comment your guess" + (tease or "!") + tags_end +
                   f"\n\n{p['credit']}\n\n#geography #travel #geoguessr #guessthecountry #quiz #trivia")
        detail = f"Where in the World — {p['place']}, {p['country']}"

    open(f"{OUT}/{name}.txt", "w").write(caption)
    print(json.dumps({"date": str(day), "slot": slot, "game": game, "post": post_no, "video": out, "caption_file": f"{OUT}/{name}.txt", "detail": detail}))

if __name__ == "__main__":
    main()
