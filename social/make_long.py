"""Longer (60s+) 'full round' videos, made for TikTok's 1-minute rule. Answers ARE revealed after each round.
Usage:
  python3 make_long.py wcf <idA:idB,idA:idB,...> <out.mp4>     # Which Came First? matchups
  python3 make_long.py hmy <qid,qid,...> <out.mp4>             # How Many? questions
"""
import os, sys, json
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vidkit import *

ROOT = os.environ.get("GGG_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MINT = (124, 240, 181)

def yearlabel(x):
    y = int(x["year"]); s = f"{-y} BC" if y < 0 else (f"AD {y}" if y < 1000 else str(y))
    return ("c. " if x.get("circa") else "") + s

def num(n):
    n = float(n)
    if n >= 1e9: return f"{n / 1e9:.3g} billion"
    if n >= 1e7: return f"{n / 1e6:.3g} million"
    return f"{n:,.0f}" if n == int(n) else f"{n:,.1f}"

def render(out, title, accent, intro_lines, rounds, t_round, draw_round, end1, end2, game, score_line):
    T_IN, T_END = 2.5, 4.5
    total = T_IN + t_round * len(rounds) + T_END
    au = Audio(total)
    au.tone(.2, 660, .3, .2); au.tone(.35, 990, .4, .2)
    cd = t_round - 5.0
    for k in range(len(rounds)):
        t0 = T_IN + k * t_round
        au.tone(t0 + .05, 520, .15, .12)
        for j in range(3): au.tone(t0 + cd + j, 880, .2, .2)
        au.tone(t0 + cd + 3, 1320, .6, .28); au.tone(t0 + cd + 3.09, 1760, .6, .18)
    proc = encoder(out, au.save()); bg = background()
    for fi in range(int(total * FPS)):
        t = fi / FPS; im = bg.copy(); d = ImageDraw.Draw(im)
        if t < T_IN:
            k = ease(t / .5)
            for i, (txt, sz, col) in enumerate(intro_lines):
                if t > i * .35: ctext(d, W / 2, 600 + i * 120 - (1 - k) * 60, txt, font(HEAD, sz), col)
        elif t < total - T_END:
            k = int((t - T_IN) // t_round); lt = t - T_IN - k * t_round
            ctext(d, W / 2, 120, title, font(HEAD, 76), accent)
            ctext(d, W / 2, 205, f"Round {k + 1} of {len(rounds)}", font(BOLD, 44), SOFT, False)
            draw_round(d, rounds[k], lt, cd)
        else:
            lt = t - (total - T_END)
            ctext(d, W / 2, 560, end1, font(HEAD, 76), WHITE)
            ctext(d, W / 2, 660, end2, font(HEAD, 76), WHITE)
            ctext(d, W / 2, 790, score_line, font(BOLD, 50), YELLOW, False)
            if lt > .6:
                ctext(d, W / 2, 1000, "Play a new round every day", font(BOLD, 48), SOFT, False)
                ctext(d, W / 2, 1110, "goodguessgames.com", font(HEAD, 74), accent)
                ctext(d, W / 2, 1230, f"{game} + {N_GAMES - 1} more daily games", font(BOLD, 40), SOFT, False)
                ctext(d, W / 2, 1295, "Free. No app. No sign-up.", font(BOLD, 40), SOFT, False)
        proc.stdin.write(im.tobytes())
    proc.stdin.close(); proc.wait()
    return total

def bottom(d, lt, cd, accent, prompt, reveal_txt, y=1560):
    if lt < cd:
        if lt > .8: ctext(d, W / 2, y, prompt, font(HEAD, 60), YELLOW)
    elif lt < cd + 3:
        countdown(d, 3 - int(lt - cd), 1 - ((lt - cd) % 1), y + 20, accent)
    else:
        ctext(d, W / 2, y, reveal_txt, font(HEAD, 62), MINT)

def wcf(spec, out):
    items = {x["id"]: x for x in json.load(open(ROOT + "/data/which-came-first/items.json"))["items"]}
    rounds = [(items[a], items[b]) for a, b in (p.split(":") for p in spec.split(","))]
    ACC = (255, 171, 64)
    def draw(d, r, lt, cd):
        A, B = r; win = 0 if A["year"] < B["year"] else 1; rev = lt >= cd + 3
        for i, (x, y) in enumerate(((A, 330), (B, 800))):
            b = ease((lt - i * .25) / .4)
            if b <= 0: continue
            ox = 60 + int((1 - b) * (W if i == 0 else -W)); h = 400
            won, lost = rev and i == win, rev and i != win
            d.rounded_rectangle([ox, y, ox + W - 120, y + h], 44, fill=GREEN if won else (70, 62, 140) if lost else WHITE)
            d.rounded_rectangle([ox + 30, y + 30, ox + 130, y + 130], 26, fill=YELLOW if i == 0 else ACC)
            d.text((ox + 80, y + 80), "AB"[i], font=font(HEAD, 64), fill=INK, anchor="mm")
            d.text((ox + 160, y + 80), (x.get("category") or "").upper(), font=font(BOLD, 36), fill=SOFT if rev else (150, 100, 20), anchor="lm")
            nl, fn = fit_lines(d, x["name"], HEAD, 66, W - 240, 2, 40)
            ty = y + 200 - (len(nl) - 1) * fn.size * .6
            for ln in nl: d.text((ox + (W - 120) / 2, ty), ln, font=fn, fill=WHITE if rev else INK, anchor="mm"); ty += fn.size * 1.2
            if x.get("detail"):
                dl, fd = fit_lines(d, x["detail"], BOLD, 42, W - 240, 1, 30)
                d.text((ox + (W - 120) / 2, y + h - 60), dl[0], font=fd, fill=SOFT if rev else (107, 107, 133), anchor="mm")
            if rev: d.text((ox + W - 160, y + 80), yearlabel(x), font=font(HEAD, 54), fill=WHITE, anchor="rm")
        bottom(d, lt, cd, ACC, "A or B?", f"{'AB'[win]} came first!", 1380)
    render(out, "WHICH CAME FIRST?", ACC,
           [("WHICH CAME", 110, ACC), ("FIRST?", 110, ACC), (f"{len(rounds)} rounds.", 72, WHITE), ("Keep score!", 72, YELLOW)],
           rounds, 7.5, draw, "How many did", "you get right?", "Which Came First?", f"Comment your score: 0–{len(rounds)}")

def hmy(spec, out):
    Q = {x["id"]: x for x in json.load(open(ROOT + "/data/how-many/questions.json"))["questions"]}
    rounds = [Q[i] for i in spec.split(",")]
    ACC = (255, 111, 181)
    d0 = ImageDraw.Draw(Image.new("RGB", (W, H)))
    lay = {q["id"]: fit_lines(d0, q["question"], HEAD, 72, W - 220, 5, 46) for q in rounds}
    def draw(d, q, lt, cd):
        ql, fq = lay[q["id"]]; card_h = 150 + len(ql) * fq.size * 1.2 + 60
        a = ease(lt / .4); x0 = 60 + int((1 - a) * W); top = 330
        d.rounded_rectangle([x0, top, x0 + W - 120, top + card_h], 44, fill=WHITE)
        cat = (q.get("category") or "").upper()
        if cat:
            cw = d.textlength(cat, font=font(BOLD, 34)) + 44
            d.rounded_rectangle([x0 + (W - 120 - cw) / 2, top + 40, x0 + (W - 120 + cw) / 2, top + 96], 28, fill=ACC)
            d.text((x0 + (W - 120) / 2, top + 68), cat, font=font(BOLD, 34), fill=INK, anchor="mm")
        y = top + 150 + fq.size * .6
        for ln in ql: d.text((x0 + (W - 120) / 2, y), ln, font=fq, fill=INK, anchor="mm"); y += fq.size * 1.2
        yb = top + card_h + 220
        if lt < cd:
            if lt > .8: ctext(d, W / 2, yb, "Make your guess!", font(HEAD, 60), YELLOW)
        elif lt < cd + 3:
            countdown(d, 3 - int(lt - cd), 1 - ((lt - cd) % 1), yb + 20, ACC)
        else:
            ctext(d, W / 2, yb, ("About " if q.get("approx") else "") + num(q["answer"]), font(HEAD, 92), MINT)
            if q.get("unit"): ctext(d, W / 2, yb + 100, q["unit"], font(BOLD, 50), WHITE, False)
    render(out, "HOW MANY?", ACC,
           [("HOW MANY?", 120, ACC), (f"{len(rounds)} questions.", 72, WHITE), ("Guess the number.", 64, WHITE), ("Within 25% = 1 point", 60, YELLOW)],
           rounds, 9.5, draw, "How many points", "did you get?", "How Many?", f"Comment your score: 0–{len(rounds)}")

if __name__ == "__main__":
    {"wcf": wcf, "hmy": hmy}[sys.argv[1]](sys.argv[2], sys.argv[3])
    print(json.dumps({"out": sys.argv[3]}))
