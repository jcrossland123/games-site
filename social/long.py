"""Make the weekly LONG (60s+) 'full round' video + caption, for comparing against the short daily videos.
Usage: python3 social/long.py YYYY-MM-DD   (the date it will post; one a week, on Wednesdays)
Writes /tmp/ggg/out/<date>-long.mp4 and <date>-long.txt, prints a JSON summary.
Rotates week by week: Which Came First? (8 matchups) -> How Many? (6 questions) -> Daily Dash (10 questions).
Answers are shown after every round (people stay to see them). Only past puzzles are used, never today's.
"""
import os, sys, json, random, subprocess, datetime
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from daily import load, spread, CACHE, OUT

FIRST = datetime.date(2026, 12, 9)   # first long video (a Wednesday)
ROTA = ["wcf", "hmy", "dd"]

def main():
    day = datetime.date.fromisoformat(sys.argv[1])
    wk = (day - FIRST).days // 7
    game = ROTA[wk % len(ROTA)]; n = wk // len(ROTA)          # n = how many times this game has had a long video
    os.makedirs(OUT, exist_ok=True); out = f"{OUT}/{day}-long.mp4"
    env = dict(os.environ, GGG_ROOT=ROOT, GGG_CACHE=CACHE)
    end = "\n\nPlay a new round free every day at goodguessgames.com (link in bio)"
    if game == "wcf":
        I = [x for x in load("data/which-came-first/items.json")["items"] if x.get("approved") is not False]
        def okp(a, b):
            if a["year"] == b["year"]: return False
            gap = abs(a["year"] - b["year"]); age = 2026 - min(a["year"], b["year"])
            if (a.get("circa") or b.get("circa")) and gap < max(15, .1 * age): return False
            return gap <= max(30, .3 * age)
        pairs = spread([(a, b) for i, a in enumerate(I) for b in I[i + 1:] if okp(a, b)], lambda p: p[0]["category"], "wcf-long")
        pick, used, j = [], set(), n * 40
        while len(pick) < 8:
            a, b = pairs[j % len(pairs)]; j += 1
            if a["id"] in used or b["id"] in used: continue
            if random.Random(a["id"] + b["id"] + "L").random() < .5: a, b = b, a
            pick.append((a, b)); used |= {a["id"], b["id"]}
        subprocess.run(["python3", HERE + "/make_long.py", "wcf", ",".join(f"{a['id']}:{b['id']}" for a, b in pick), out], env=env, check=True, capture_output=True)
        caption = ("8 rounds of Which Came First? ⏳ How many did you get right? Comment your score!" + end +
                   "\n\n#history #whichcamefirst #quiz #trivia #funfacts #didyouknow #triviachallenge")
        detail = "LONG · Which Came First? — 8 matchups: " + " / ".join(f"{a['name']} vs {b['name']}" for a, b in pick)
    elif game == "hmy":
        Q = [q for q in load("data/how-many/questions.json")["questions"] if q.get("approved") is not False and q.get("mode") != "practice"]
        past = Q[:max(6, ((day - datetime.date(2026, 11, 30)).days - 1) * 5)]   # only questions from days already played
        pick = random.Random(f"hmy-long-{day}").sample(past, 6)
        subprocess.run(["python3", HERE + "/make_long.py", "hmy", ",".join(q["id"] for q in pick), out], env=env, check=True, capture_output=True)
        caption = ("6 How Many? questions 🔢 Within 25% = 1 point. Comment your score!" + end +
                   "\n\n#howmany #guess #estimation #quiz #trivia #funfacts #triviachallenge")
        detail = "LONG · How Many? — 6 questions: " + " / ".join(q["question"] for q in pick)
    else:
        Qd = load("data/daily-dash/questions.json"); per = Qd.get("per_day", 30)
        pool = [q for q in Qd["questions"] if q.get("approved", True) and len(q.get("wrong", [])) == 3]
        dash = max(0, (day - datetime.date(2026, 11, 30)).days - 2)          # two days ago, so it differs from the short video
        cand = [pool[(dash * per + k) % len(pool)] for k in range(per)]
        random.Random(f"dd-long-{day}").shuffle(cand)
        pick = [q for q in cand if len(q["question"]) <= 90 and max(len(o) for o in [q["answer"]] + q["wrong"]) <= 26][:10]
        subprocess.run(["python3", HERE + "/make_dd.py", ",".join(q["id"] for q in pick), out], env=env, check=True, capture_output=True)
        caption = (f"10 questions from Daily Dash #{dash + 1} ⚡ How many can you get? Comment your score!" + end +
                   "\n\nThe real game: 60 seconds, +2 right, −1 wrong, one try a day, and a leaderboard." +
                   "\n\n#trivia #quiz #generalknowledge #triviachallenge #brainteaser #dailygame")
        detail = f"LONG · Daily Dash — 10 questions from Dash #{dash + 1}"
    open(f"{OUT}/{day}-long.txt", "w").write(caption)
    dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], capture_output=True, text=True).stdout.strip()
    print(json.dumps({"date": str(day), "game": game, "video": out, "caption_file": f"{OUT}/{day}-long.txt", "seconds": round(float(dur), 1), "detail": detail}))

if __name__ == "__main__":
    main()
