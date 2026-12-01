"""Vertical 'Which came first?' clip from two Which Came First? items.
Usage: python3 make_wcf.py <id-A> <id-B> <out.mp4> [post-number]
"""
import os, sys, json
from PIL import ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vidkit import *

ROOT = os.environ.get("GGG_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ACC = (255, 171, 64)

def year(x):
    y = int(x["year"]); s = f"{-y} BC" if y < 0 else (f"AD {y}" if y < 1000 else str(y))
    return ("c. " if x.get("circa") else "") + s

def main(ida, idb, out, post=None):
    items = {x["id"]: x for x in json.load(open(ROOT + "/data/which-came-first/items.json"))["items"]}
    A, B = items[ida], items[idb]; win = 0 if A["year"] < B["year"] else 1
    t_cd, t_up = 5.5, 8.5
    t_end = t_up + (4.0 if REVEAL else 3.0); total = t_end + 3.5
    au = Audio(total)
    au.tone(.2, 660, .3, .2); au.tone(.35, 990, .4, .2)
    for j in range(3): au.tone(t_cd + j, 880, .22, .22)
    if REVEAL: au.tone(t_up, 1320, .7, .3); au.tone(t_up + .09, 1760, .7, .2)
    else: au.tone(t_up, 660, .5, .25)
    proc = encoder(out, au.save()); bg = background()
    for fi in range(int(total * FPS)):
        t = fi / FPS; im = bg.copy(); d = ImageDraw.Draw(im)
        if t >= t_end:
            end_card(d, "How good is your", "sense of history?", "Which Came First?", ACC)
            proc.stdin.write(im.tobytes()); continue
        ctext(d, W / 2, 150, "WHICH CAME", font(HEAD, 100), ACC)
        ctext(d, W / 2, 255, "FIRST?", font(HEAD, 100), ACC)
        for i, (x, y) in enumerate(((A, 400), (B, 880))):
            b = ease((t - .3 - i * .35) / .45)
            if b <= 0: continue
            ox = 60 + int((1 - b) * (W if i == 0 else -W)); h = 400
            won = REVEAL and t >= t_up and i == win; lost = REVEAL and t >= t_up and i != win
            d.rounded_rectangle([ox, y, ox + W - 120, y + h], 44, fill=GREEN if won else (70, 62, 140) if lost else WHITE)
            d.rounded_rectangle([ox + 30, y + 30, ox + 130, y + 130], 26, fill=YELLOW if i == 0 else ACC)
            d.text((ox + 80, y + 80), "AB"[i], font=font(HEAD, 64), fill=INK, anchor="mm")
            cat = (x.get("category") or "").upper()
            d.text((ox + 160, y + 80), cat, font=font(BOLD, 36), fill=SOFT if (won or lost) else (150, 100, 20), anchor="lm")
            nl, fn = fit_lines(d, x["name"], HEAD, 68, W - 240, 2, 40)
            ty = y + 200 - (len(nl) - 1) * fn.size * .6
            for ln in nl: d.text((ox + (W - 120) / 2, ty), ln, font=fn, fill=WHITE if (won or lost) else INK, anchor="mm"); ty += fn.size * 1.2
            if x.get("detail"):
                dl, fd = fit_lines(d, x["detail"], BOLD, 44, W - 240, 1, 30)
                d.text((ox + (W - 120) / 2, y + h - 60), dl[0], font=fd, fill=SOFT if (won or lost) else (107, 107, 133), anchor="mm")
            if REVEAL and t >= t_up:
                d.text((ox + W - 160, y + 80), year(x), font=font(HEAD, 54), fill=WHITE, anchor="rm")
        yb = 1470
        if t < t_cd:
            if t > 1.5: ctext(d, W / 2, yb, "Comment A or B!", font(HEAD, 66), YELLOW)
        elif t < t_up:
            countdown(d, 3 - int(t - t_cd), 1 - ((t - t_cd) % 1), yb + 30, ACC)
        elif REVEAL:
            ctext(d, W / 2, yb, f"{'AB'[win]} came first!", font(HEAD, 72), (124, 240, 181))
        else:
            times_up(d, yb)
        proc.stdin.write(im.tobytes())
    proc.stdin.close(); proc.wait()
    w = (A, B)[win]; l = (A, B)[1 - win]
    print(json.dumps({"out": out, "A": A["name"], "B": B["name"], "answer": "AB"[win],
                      "years": f"{w['name']} {year(w)} vs {l['name']} {year(l)}"}))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else None)
