"""Make today's Good Guess Games social video + caption.
Usage: python3 social/daily.py [YYYY-MM-DD]   (default: today, New York time)
Writes /tmp/ggg/out/<date>.mp4 and <date>.txt, prints a JSON summary.
Schedule: Mon/Thu Say What?, Tue/Fri Rent Check, Wed/Sat Where in the World, Sun off.
Nothing here needs state: what to post is worked out from the date.
"""
import os, sys, json, random, subprocess, datetime
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
CACHE = os.environ.get("GGG_CACHE", "/tmp/ggg"); OUT = CACHE + "/out"
START = datetime.date(2026, 11, 30)          # first post (a Monday)
GAME = {0: "sw", 3: "sw", 1: "rc", 4: "rc", 2: "wiw", 5: "wiw"}   # weekday -> game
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

def main():
    tz = ZoneInfo("America/New_York")
    day = datetime.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else datetime.datetime.now(tz).date()
    game = GAME.get(day.weekday())
    if day < START or not game:
        print(json.dumps({"date": str(day), "game": None, "note": "No post today (Sunday or before start)."})); return
    days = [START + datetime.timedelta(d) for d in range((day - START).days)]
    post_no = 1 + sum(1 for d in days if d.weekday() in GAME)
    n = sum(1 for d in days if GAME.get(d.weekday()) == game)       # how many of this game posted before
    os.makedirs(OUT, exist_ok=True); out = f"{OUT}/{day}.mp4"
    env = dict(os.environ, GGG_ROOT=ROOT, GGG_CACHE=CACHE)
    tags_end = "\n\nPlay free every day at goodguessgames.com (link in bio)"

    if game == "sw":
        S = [s for s in load("data/say-what/sentences.json")["sentences"] if s.get("approved") and s["lang"] in SW_LANGS]
        S = spread(S, lambda s: s["lang"], "sw-social")
        s = S[n % len(S)]
        r = subprocess.run(["python3", HERE + "/make_sw.py", s["id"], out, str(post_no)], env=env, capture_output=True, text=True, check=True)
        info = json.loads(r.stdout.strip().splitlines()[-1])
        caption = ("Can you guess the language? 🗣️ Comment A, B, C or D before the answer pops up!" + tags_end +
                   "\n\n#guessthelanguage #languages #languagelearning #quiz #polyglot #trivia")
        detail = f"Say What? — {info['lang']}: \"{s['text']}\""
    elif game == "rc":
        H = [h for h in load("data/rent-check/homes.json")["homes"] if h.get("approved")]
        pairs = [(a, b) for i, a in enumerate(H) for b in H[i + 1:]
                 if a["city"] != b["city"] and max(a["rent_usd"], b["rent_usd"]) / min(a["rent_usd"], b["rent_usd"]) <= 1.6]
        pairs = spread(pairs, lambda p: p[0]["id"], "rc-social")
        a, b = pairs[n % len(pairs)]
        if random.Random(f"{a['id']}{b['id']}").random() < .5: a, b = b, a
        for h in (a, b): fetch(h["image_url"], f"{CACHE}/rc/{h['id']}.jpg")
        r = subprocess.run(["python3", HERE + "/make_rc.py", a["id"], b["id"], out, str(post_no)], env=env, capture_output=True, text=True, check=True)
        caption = ("Which costs more to rent? 🏠 Comment A or B!" + tags_end +
                   f"\n\nRent data: {a['source']}; {b['source']}.\n{a['credit']} / {b['credit']}" +
                   "\n\n#rent #realestate #housing #quiz #guessthecost #trivia")
        detail = f"Rent Check — {a['city']} vs {b['city']}"
    else:
        P = [p for p in load("data/where-in-the-world/photos.json")["photos"] if p.get("approved") and not p.get("sample")]
        P = spread(P, lambda p: p["country"], "wiw-social")
        p = P[n % len(P)]
        fetch(p["image_url"], f"{CACHE}/wiw/{p['id']}.jpg")
        r = subprocess.run(["python3", HERE + "/make_wiw.py", p["id"], out, str(post_no)], env=env, capture_output=True, text=True, check=True)
        caption = ("Where in the world was this photo taken? 🌍 Comment your guess!" + tags_end +
                   f"\n\n{p['credit']}\n\n#geography #travel #geoguessr #guessthecountry #quiz #trivia")
        detail = f"Where in the World — {p['place']}, {p['country']}"

    open(f"{OUT}/{day}.txt", "w").write(caption)
    print(json.dumps({"date": str(day), "game": game, "post": post_no, "video": out, "caption_file": f"{OUT}/{day}.txt", "detail": detail}))

if __name__ == "__main__":
    main()
