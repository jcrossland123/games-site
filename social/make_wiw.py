"""Vertical 'Where in the world?' TikTok clip from a Where in the World photo.
Usage: python3 make_wiw.py <photo-id> <out.mp4> [day-number]
Photos are expected in /home/claude/tiktok/wiw/<id>.jpg
"""
import os as _os
ROOT = _os.environ.get("GGG_ROOT", _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))
CACHE = _os.environ.get("GGG_CACHE", "/tmp/ggg")

import json, sys, subprocess, os, tempfile, random, math, textwrap
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1080, 1920, 30
REVEAL = _os.environ.get("GGG_REVEAL") == "1"   # show the answer at the end (old style)
BG1, BG2 = (42, 31, 143), (27, 20, 100)
GREEN, YELLOW, INK, WHITE, SOFT = (61, 220, 151), (255, 201, 60), (26, 26, 46), (255, 255, 255), (217, 214, 245)
TILE = [(255, 201, 60), (61, 220, 151), (255, 138, 101), (79, 195, 247)]
F = "/usr/share/fonts/truetype/google-fonts/ofl/"
HEAD, BOLD = F + "archivoblack/ArchivoBlack-Regular.ttf", F + "firasans/FiraSans-Bold.ttf"
PHOTOS = CACHE + "/wiw/"
DATA = ROOT + "/data/where-in-the-world/photos.json"

def font(p, s): return ImageFont.truetype(p, s)
def ctext(d, x, y, txt, f, fill, shadow=True):
    if shadow: d.text((x + 4, y + 5), txt, font=f, fill=(10, 8, 50), anchor="mm")
    d.text((x, y), txt, font=f, fill=fill, anchor="mm")
def fit(d, txt, path, size, maxw):
    while size > 28 and d.textlength(txt, font=font(path, size)) > maxw: size -= 2
    return font(path, size)
def ease(x): x = min(max(x, 0), 1); return 1 - (1 - x) ** 3
def dist(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a["lat"], a["lon"], b["lat"], b["lon"]))
    return math.acos(min(1, math.sin(la1) * math.sin(la2) + math.cos(la1) * math.cos(la2) * math.cos(lo1 - lo2)))

def crop_focus(img, w, h, fx, fy):
    s = max(w / img.width, h / img.height); img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    cx, cy = img.width * fx / 100, img.height * fy / 100
    x = int(min(max(cx - w / 2, 0), img.width - w)); y = int(min(max(cy - h / 2, 0), img.height - h))
    return img.crop((x, y, x + w, y + h))

def main(pid, out, day=None):
    L = json.load(open(DATA))["photos"]
    p = next(x for x in L if x["id"] == pid)
    rnd = random.Random(pid)
    near = sorted((x for x in L if x["country"] != p["country"]), key=lambda x: dist(p, x))
    pool = list(dict.fromkeys(x["country"] for x in near))[:7]
    choices = rnd.sample(pool, 3) + [p["country"]]; rnd.shuffle(choices)
    correct = choices.index(p["country"])

    t_cd, t_rev, t_end, total = 5.0, 8.0, 13.5, 16.5
    if not REVEAL: t_end, total = t_rev + 3.0, t_rev + 6.0
    sr = 24000; audio = np.zeros(int(total * sr), np.float32)
    def tone(t0, f, d, v):
        n = int(d * sr); tt = np.arange(n) / sr; i = int(t0 * sr)
        audio[i:i + n] += (np.sin(2 * np.pi * f * tt) * np.exp(-tt * 14) * v).astype(np.float32)
    for j in range(3): tone(t_cd + j, 880, .25, .25)
    if REVEAL: tone(t_rev, 1320, .7, .3); tone(t_rev + .09, 1760, .7, .2)
    else: tone(t_rev, 660, .5, .25)
    tmp = tempfile.mkdtemp(); wav = os.path.join(tmp, "a.wav"); sf.write(wav, audio, sr)

    PW, PH, PX, PY = 960, 760, 60, 290
    base = Image.open(PHOTOS + pid + ".jpg").convert("RGB")
    big = crop_focus(base, int(PW * 1.45), int(PH * 1.45), p.get("focus_x", 50), p.get("focus_y", 50))
    mask = Image.new("L", (PW, PH), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, PW, PH], 40, fill=255)
    g = np.linspace(0, 1, H)[:, None, None]
    bg = Image.fromarray(np.repeat(np.array(BG1) * (1 - g) + np.array(BG2) * g, W, 1).astype("uint8"))
    fC, fSm = font(HEAD, 50), font(BOLD, 40)

    proc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-preset", "veryfast",
        "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", out], stdin=subprocess.PIPE)
    for fi in range(int(total * FPS)):
        t = fi / FPS
        im = bg.copy(); d = ImageDraw.Draw(im)
        if t >= t_end:
            ctext(d, W / 2, 640, "One photo. Anywhere", font(HEAD, 66), WHITE)
            ctext(d, W / 2, 735, "on Earth. Every day.", font(HEAD, 66), WHITE)
            ctext(d, W / 2, 900, "goodguessgames.com", font(HEAD, 74), GREEN)
            ctext(d, W / 2, 1030, "Where in the World + 3 more games", fSm, SOFT, False)
            ctext(d, W / 2, 1100, "Free. No app. No sign-up.", fSm, SOFT, False)
            proc.stdin.write(im.tobytes()); continue
        ctext(d, W / 2, 130, "WHERE IN THE WORLD?", font(HEAD, 70), WHITE)
        if day: ctext(d, W / 2, 222, f"Day {day}", fSm, SOFT, False)
        # slow Ken Burns zoom-out
        z = 1.0 + 0.45 * (1 - (1 - min(t / t_rev, 1)) ** 2)
        cw, ch = int(PW * z), int(PH * z)
        ox, oy = (big.width - cw) // 2, (big.height - ch) // 2
        frame = big.crop((ox, oy, ox + cw, oy + ch)).resize((PW, PH), Image.BILINEAR)
        im.paste(frame, (PX, PY), mask)
        if t >= t_rev and REVEAL:  # place label on photo
            k = ease((t - t_rev) / .4)
            lab = f"{p['place']}, {p['country']}" if p["place"] != p["country"] else p["country"]
            f = fit(d, lab, HEAD, 54, PW - 80)
            tw = d.textlength(lab, font=f); y = PY + PH - 40 - int(60 * k)
            d.rounded_rectangle([W / 2 - tw / 2 - 30, y - 50, W / 2 + tw / 2 + 30, y + 40], 30, fill=GREEN)
            d.text((W / 2, y - 5), lab, font=f, fill=INK, anchor="mm")
        # 2x2 choices
        for i, c in enumerate(choices):
            if t < 0.8 + i * .15: continue
            bx = 60 + (i % 2) * 490; by = 1090 + (i // 2) * 150
            col, txtc, tile = WHITE, INK, TILE[i]
            if t >= t_rev and REVEAL:
                if i == correct: col = GREEN
                else: col, txtc, tile = (90, 84, 160), (190, 186, 230), (120, 114, 185)
            d.rounded_rectangle([bx, by + 8, bx + 470, by + 128], 30, fill=(10, 8, 50))
            d.rounded_rectangle([bx, by, bx + 470, by + 120], 30, fill=col)
            d.rounded_rectangle([bx + 16, by + 18, bx + 100, by + 102], 22, fill=tile)
            d.text((bx + 58, by + 60), "ABCD"[i], font=fC, fill=INK, anchor="mm")
            d.text((bx + 120, by + 60), c, font=fit(d, c, HEAD, 44, 330), fill=txtc, anchor="lm")
        yb = 1440
        if t < t_cd:
            if t > 1.6: ctext(d, W / 2, yb, "Comment your guess!", font(HEAD, 56), YELLOW)
        elif t < t_rev:
            ctext(d, W / 2, yb, str(3 - int(t - t_cd)), font(HEAD, 120), YELLOW)
        elif not REVEAL:
            ctext(d, W / 2, yb - 20, "Time's up!", font(HEAD, 66), YELLOW)
            ctext(d, W / 2, yb + 60, "Comment your answer", font(BOLD, 48), WHITE, False)
            ctext(d, W / 2, yb + 120, "Answer in our next post", fSm, SOFT, False)
        else:
            lines = textwrap.wrap(p["clue"], 40)[:3]
            for j, ln in enumerate(lines):
                ctext(d, W / 2, yb - 30 + j * 56, ln, font(BOLD, 44), SOFT, False)
        proc.stdin.write(im.tobytes())
    proc.stdin.close(); proc.wait()
    print(json.dumps({"out": out, "answer": p["country"], "place": p["place"], "choices": choices, "credit": p["credit"]}))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
