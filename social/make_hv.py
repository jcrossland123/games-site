"""Vertical 'Which comment got the most likes?' clip from a Hivemind question.
Usage: python3 make_hv.py <question-id> <out.mp4> [post-number]
"""
import os, sys, json, random
from PIL import ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vidkit import *

ROOT = os.environ.get("GGG_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ACC = (255, 201, 60)

def main(qid, out, post=None):
    q = {x.get("id"): x for x in json.load(open(ROOT + "/data/hivemind/questions.json"))["questions"]}[qid]
    cs = q["comments"][:]; random.Random(qid + "-video").shuffle(cs)
    win = max(range(4), key=lambda i: cs[i]["likes"])

    # ---- layout (worked out once) ----
    from PIL import Image
    d0 = ImageDraw.Draw(Image.new("RGB", (W, H)))
    hl, fh = fit_lines(d0, q["headline"], HEAD, 52, W - 200, 3, 36)
    head_h = 120 + len(hl) * fh.size * 1.2 + 30
    top = 270; ybot = 1560
    for size in range(40, 27, -2):
        blocks = [fit_lines(d0, c["text"], BOLD, size, W - 300, 5, size) for c in cs]
        hs = [max(130, 40 + len(ls) * f.size * 1.22) for ls, f in blocks]
        if top + head_h + 30 + sum(hs) + 3 * 18 <= ybot: break

    T_READ = 6.0 + 0.012 * sum(len(c["text"]) for c in cs)    # longer comments get more reading time
    t_cd = min(T_READ, 13.0); t_up = t_cd + 3.0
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
            end_card(d, "Do you think like", "the internet?", "Hivemind", ACC)
            proc.stdin.write(im.tobytes()); continue
        ctext(d, W / 2, 110, "HIVEMIND", font(HEAD, 92), ACC)
        ctext(d, W / 2, 200, "Which comment got the most likes?", font(BOLD, 46), WHITE, False)
        # headline card
        a = ease(t / .4); x0 = 60 + int((1 - a) * W)
        d.rounded_rectangle([x0, top, x0 + W - 120, top + head_h], 40, fill=WHITE)
        chip = (q.get("platform") or "News").upper()
        cw = d.textlength(chip, font=font(BOLD, 30)) + 40
        d.rounded_rectangle([x0 + 36, top + 30, x0 + 36 + cw, top + 80], 25, fill=(255, 240, 200))
        d.text((x0 + 56, top + 55), chip, font=font(BOLD, 30), fill=(140, 95, 0), anchor="lm")
        y = top + 115 + fh.size * .6
        for ln in hl: d.text((x0 + 44, y), ln, font=fh, fill=INK, anchor="lm"); y += fh.size * 1.2
        # comments
        y = top + head_h + 30
        for i, ((ls, f), h) in enumerate(zip(blocks, hs)):
            b = ease((t - .6 - i * .35) / .4)
            if b > 0:
                ox = 60 + int((1 - b) * (-W if i % 2 else W))
                won = REVEAL and t >= t_up and i == win; lost = REVEAL and t >= t_up and i != win
                d.rounded_rectangle([ox, y, ox + W - 120, y + h], 32, fill=GREEN if won else (70, 62, 140) if lost else CARD)
                d.rounded_rectangle([ox + 22, y + h / 2 - 40, ox + 102, y + h / 2 + 40], 22, fill=ACC)
                d.text((ox + 62, y + h / 2), "ABCD"[i], font=font(HEAD, 48), fill=INK, anchor="mm")
                ty = y + h / 2 - (len(ls) - 1) * f.size * 1.22 / 2
                for ln in ls:
                    d.text((ox + 130, ty), ln, font=f, fill=WHITE if won else (190, 185, 230) if lost else INK, anchor="lm"); ty += f.size * 1.22
                if REVEAL and t >= t_up:
                    d.text((ox + W - 150, y + 26), f"♥ {cs[i]['likes']:,}", font=font(BOLD, 34), fill=WHITE if won else SOFT, anchor="rm")
            y += h + 18
        yb = 1660
        if t < t_cd:
            if t > 2.0: ctext(d, W / 2, yb, "Comment A, B, C or D!", font(HEAD, 60), ACC)
        elif t < t_up:
            countdown(d, 3 - int(t - t_cd), 1 - ((t - t_cd) % 1), yb, ACC)
        elif REVEAL:
            ctext(d, W / 2, yb, f"It's {'ABCD'[win]}!", font(HEAD, 72), (124, 240, 181))
        else:
            times_up(d, yb - 20)
        proc.stdin.write(im.tobytes())
    proc.stdin.close(); proc.wait()
    print(json.dumps({"out": out, "headline": q["headline"], "answer": "ABCD"[win], "likes": cs[win]["likes"],
                      "top_comment": cs[win]["text"]}))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
