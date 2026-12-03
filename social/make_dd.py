"""Vertical 'Daily Dash' quiz clip: 3 questions from a past Daily Dash, countdown, reveal.
Usage: python3 make_dd.py <id1,id2,id3> <out.mp4> [post-number]
"""
import os as _os
ROOT = _os.environ.get("GGG_ROOT", _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))

import json, sys, subprocess, os, tempfile, random
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1080, 1920, 30
BG1, BG2 = (42, 31, 143), (27, 20, 100)
LAV, GREEN, YELLOW, RED = (179, 136, 255), (43, 182, 115), (255, 201, 60), (229, 56, 59)
INK, WHITE, SOFT, CARD, DIM = (26, 26, 46), (255, 255, 255), (217, 214, 245), (243, 242, 250), (120, 112, 170)
F = "/usr/share/fonts/truetype/google-fonts/ofl/"
HEAD, BOLD = F + "archivoblack/ArchivoBlack-Regular.ttf", F + "firasans/FiraSans-Bold.ttf"
DATA = ROOT + "/data/daily-dash/questions.json"

T_INTRO, T_Q, T_END = 0.0, 6.4, 4.0   # no title card: question 1 is on screen from the first frame          # seconds
Q_CD, Q_REV = 2.2, 5.2                       # countdown starts / answer revealed (within a question)

_fc = {}
def font(p, s):
    if (p, s) not in _fc: _fc[(p, s)] = ImageFont.truetype(p, s)
    return _fc[(p, s)]

def ctext(d, x, y, txt, f, fill, shadow=True, anchor="mm"):
    if shadow: d.text((x + 4, y + 5), txt, font=f, fill=(10, 8, 50), anchor=anchor)
    d.text((x, y), txt, font=f, fill=fill, anchor=anchor)

def wrap(d, txt, f, maxw):
    lines, cur = [], ""
    for w in txt.split():
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= maxw: cur = t
        else: lines.append(cur); cur = w
    return lines + [cur]

def fit_lines(d, txt, path, size, maxw, maxlines):
    while size > 40:
        ls = wrap(d, txt, font(path, size), maxw)
        if len(ls) <= maxlines: return ls, font(path, size)
        size -= 4
    return wrap(d, txt, font(path, size), maxw), font(path, size)

def background():
    g = np.linspace(0, 1, H)[:, None, None]
    arr = np.array(BG1) * (1 - g) + np.array(BG2) * g
    return Image.fromarray(np.repeat(arr, W, 1).astype("uint8"))

def ease(x): x = min(max(x, 0), 1); return 1 - (1 - x) ** 3

def main(ids, out, post=None):
    allq = {q["id"]: q for q in json.load(open(DATA))["questions"]}
    qs = []
    for qid in ids.split(","):
        q = allq[qid]; opts = [q["answer"]] + q["wrong"]
        random.Random(qid + "-video").shuffle(opts)
        qs.append((q, opts, opts.index(q["answer"])))
    total = T_INTRO + T_Q * len(qs) + T_END

    sr = 24000; audio = np.zeros(int(total * sr) + sr, np.float32)
    def tone(t0, f, d, v, decay=14):
        n = int(d * sr); tt = np.arange(n) / sr; i = int(t0 * sr)
        audio[i:i + n] += (np.sin(2 * np.pi * f * tt) * np.exp(-tt * decay) * v).astype(np.float32)
    tone(0.2, 660, .3, .2); tone(0.35, 990, .4, .2)
    for k in range(len(qs)):
        t0 = T_INTRO + k * T_Q
        tone(t0 + .05, 520, .15, .12); tone(t0 + .15, 780, .2, .12)
        for j in range(3): tone(t0 + Q_CD + j, 880, .2, .22)
        tone(t0 + Q_REV, 1320, .7, .3); tone(t0 + Q_REV + .09, 1760, .7, .2)
    tone(total - T_END + .1, 660, .5, .2); tone(total - T_END + .25, 990, .5, .2); tone(total - T_END + .4, 1320, .8, .2)
    tmp = tempfile.mkdtemp(); wav = os.path.join(tmp, "a.wav"); sf.write(wav, audio[:int(total * sr)], sr)

    bg = background()
    proc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-preset", "veryfast",
        "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", out], stdin=subprocess.PIPE)

    for fi in range(int(total * FPS)):
        t = fi / FPS
        im = bg.copy(); d = ImageDraw.Draw(im)
        if t < T_INTRO:                                           # ---- intro
            k = ease(t / .5)
            ctext(d, W / 2, 640 - (1 - k) * 80, "DAILY DASH", font(HEAD, 120), LAV)
            ctext(d, W / 2, 790, "60-second trivia", font(HEAD, 64), WHITE)
            if t > .6: ctext(d, W / 2, 980, f"{len(qs)} questions.", font(HEAD, 72), YELLOW)
            if t > 1.0: ctext(d, W / 2, 1080, "How many can you get?", font(HEAD, 64), YELLOW)
        elif t < total - T_END:                                   # ---- questions
            k = int((t - T_INTRO) // T_Q); lt = t - T_INTRO - k * T_Q
            q, opts, right = qs[k]
            ctext(d, W / 2, 120, "DAILY DASH", font(HEAD, 64), LAV)
            ctext(d, W / 2, 200, f"Question {k + 1} of {len(qs)}", font(BOLD, 44), SOFT, False)
            # question card
            cy = 300; a = 1 if k == 0 else ease(lt / .35)
            x0 = 60 + int((1 - a) * W)
            d.rounded_rectangle([x0, cy, x0 + W - 120, cy + 430], 44, fill=WHITE)
            d.rounded_rectangle([x0 + 40, cy + 36, x0 + 40 + d.textlength(q["category"].upper(), font=font(BOLD, 34)) + 44, cy + 92], 28, fill=(239, 231, 255))
            d.text((x0 + 62, cy + 64), q["category"].upper(), font=font(BOLD, 34), fill=(91, 45, 181), anchor="lm")
            lines, fq = fit_lines(d, q["question"], HEAD, 66, W - 220, 4)
            lh = fq.size * 1.22; y = cy + 130 + (300 - lh * len(lines)) / 2 + lh / 2
            for ln in lines: d.text((x0 + 50, y), ln, font=fq, fill=INK, anchor="lm"); y += lh
            # options
            for i, o in enumerate(opts):
                b = 1 if k == 0 else ease((lt - .35 - i * .15) / .3)
                if b <= 0: continue
                oy = 790 + i * 160; ox = 60 + int((1 - b) * -W)
                revealed = lt >= Q_REV
                fill, fg = CARD, INK
                if revealed and i == right: fill, fg = GREEN, WHITE
                elif revealed: fill, fg = (70, 62, 140), DIM
                d.rounded_rectangle([ox, oy, ox + W - 120, oy + 130], 34, fill=fill)
                d.rounded_rectangle([ox + 22, oy + 22, ox + 108, oy + 108], 24, fill=YELLOW if not revealed or i == right else (90, 82, 160))
                d.text((ox + 65, oy + 65), "ABCD"[i], font=font(HEAD, 54), fill=INK, anchor="mm")
                fo = font(HEAD, 54)
                while d.textlength(o, font=fo) > W - 300 and fo.size > 32: fo = font(HEAD, fo.size - 2)
                d.text((ox + 140, oy + 65), o, font=fo, fill=fg, anchor="lm")
                if revealed and i == right: d.text((ox + W - 160, oy + 65), "+2", font=font(HEAD, 54), fill=WHITE, anchor="mm")
            # bottom: prompt / countdown / result
            yb = 1520
            if lt < Q_CD:
                ctext(d, W / 2, yb, "Comment A, B, C or D!", font(HEAD, 60), YELLOW)
            elif lt < Q_REV:
                n = 3 - int(lt - Q_CD); p = 1 - ((lt - Q_CD) % 1)
                r = 110; cx, cyy = W / 2, yb + 20
                d.ellipse([cx - r, cyy - r, cx + r, cyy + r], fill=(60, 50, 150))
                d.pieslice([cx - r, cyy - r, cx + r, cyy + r], -90, -90 + 360 * p, fill=LAV)
                d.ellipse([cx - r + 18, cyy - r + 18, cx + r - 18, cyy + r - 18], fill=BG2)
                ctext(d, cx, cyy, str(n), font(HEAD, 110), WHITE)
            else:
                ctext(d, W / 2, yb, f"It's {'ABCD'[right]}: {q['answer']}" if len(q['answer']) < 22 else f"It's {'ABCD'[right]}!", font(HEAD, 60), (124, 240, 181))
        else:                                                     # ---- end card
            lt = t - (total - T_END)
            ctext(d, W / 2, 520, "How many did", font(HEAD, 76), WHITE)
            ctext(d, W / 2, 620, "you get?", font(HEAD, 76), WHITE)
            ctext(d, W / 2, 760, f"Comment your score: 0–{len(qs)}", font(BOLD, 52), YELLOW, False)
            if lt > .5:
                ctext(d, W / 2, 960, "Now try the real thing:", font(BOLD, 50), SOFT, False)
                ctext(d, W / 2, 1050, "60 seconds. Beat the", font(HEAD, 62), WHITE)
                ctext(d, W / 2, 1135, "leaderboard.", font(HEAD, 62), WHITE)
            if lt > 1.0:
                ctext(d, W / 2, 1300, "goodguessgames.com", font(HEAD, 74), LAV)
                ctext(d, W / 2, 1420, "Free. No app. No sign-up.", font(BOLD, 44), SOFT, False)
        proc.stdin.write(im.tobytes())
    proc.stdin.close(); proc.wait()
    print(json.dumps({"out": out, "questions": [q["question"] for q, _, _ in qs],
                      "answers": [f"{'ABCD'[r]}: {q['answer']}" for q, _, r in qs]}))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
