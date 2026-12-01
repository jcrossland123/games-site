"""Vertical 'How many?' clip from a How Many? question.
Usage: python3 make_hmy.py <question-id> <out.mp4> [post-number]
"""
import os, sys, json
from PIL import ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vidkit import *

ROOT = os.environ.get("GGG_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ACC = (255, 111, 181)

def num(n):
    n = float(n)
    if n >= 1e9: return f"{n / 1e9:.3g} billion"
    if n >= 1e7: return f"{n / 1e6:.3g} million"
    return f"{n:,.0f}" if n == int(n) else f"{n:,.1f}"

def main(qid, out, post=None):
    q = {x["id"]: x for x in json.load(open(ROOT + "/data/how-many/questions.json"))["questions"]}[qid]
    t_cd, t_up = 6.0, 9.0
    t_end = t_up + (4.0 if REVEAL else 3.0); total = t_end + 3.5
    au = Audio(total)
    au.tone(.2, 660, .3, .2); au.tone(.35, 990, .4, .2)
    for j in range(3): au.tone(t_cd + j, 880, .22, .22)
    if REVEAL: au.tone(t_up, 1320, .7, .3); au.tone(t_up + .09, 1760, .7, .2)
    else: au.tone(t_up, 660, .5, .25)
    proc = encoder(out, au.save()); bg = background()
    from PIL import Image
    d0 = ImageDraw.Draw(Image.new("RGB", (W, H)))
    ql, fq = fit_lines(d0, q["question"], HEAD, 78, W - 220, 5, 50)
    card_h = 170 + len(ql) * fq.size * 1.2 + 60
    for fi in range(int(total * FPS)):
        t = fi / FPS; im = bg.copy(); d = ImageDraw.Draw(im)
        if t >= t_end:
            end_card(d, "How close", "did you get?", "How Many?", ACC)
            proc.stdin.write(im.tobytes()); continue
        ctext(d, W / 2, 150, "HOW MANY?", font(HEAD, 110), ACC)
        ctext(d, W / 2, 250, "Guess the number", font(BOLD, 50), WHITE, False)
        a = ease((t - .2) / .45); x0 = 60 + int((1 - a) * W); top = 380
        d.rounded_rectangle([x0, top, x0 + W - 120, top + card_h], 44, fill=WHITE)
        cat = (q.get("category") or "").upper()
        if cat:
            cw = d.textlength(cat, font=font(BOLD, 34)) + 44
            d.rounded_rectangle([x0 + (W - 120 - cw) / 2, top + 44, x0 + (W - 120 + cw) / 2, top + 100], 28, fill=ACC)
            d.text((x0 + (W - 120) / 2, top + 72), cat, font=font(BOLD, 34), fill=INK, anchor="mm")
        y = top + 170 + fq.size * .6
        for ln in ql: d.text((x0 + (W - 120) / 2, y), ln, font=fq, fill=INK, anchor="mm"); y += fq.size * 1.2
        yb = top + card_h + 260
        if t < t_cd:
            if t > 1.5: ctext(d, W / 2, yb, "Comment your guess!", font(HEAD, 64), YELLOW)
            if t > 2.5: ctext(d, W / 2, yb + 90, "Closest guess wins bragging rights", font(BOLD, 42), SOFT, False)
        elif t < t_up:
            countdown(d, 3 - int(t - t_cd), 1 - ((t - t_cd) % 1), yb + 40, ACC)
        elif REVEAL:
            ctext(d, W / 2, yb, ("About " if q.get("approx") else "") + num(q["answer"]), font(HEAD, 96), (124, 240, 181))
            if q.get("unit"): ctext(d, W / 2, yb + 100, q["unit"], font(BOLD, 50), WHITE, False)
        else:
            times_up(d, yb + 20)
        proc.stdin.write(im.tobytes())
    proc.stdin.close(); proc.wait()
    ans = ("about " if q.get("approx") else "") + num(q["answer"]) + (" " + q["unit"] if q.get("unit") else "")
    print(json.dumps({"out": out, "question": q["question"], "answer": ans}))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
