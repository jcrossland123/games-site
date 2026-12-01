"""Vertical 'Which costs more?' TikTok clip from two Rent Check homes.
Usage: python3 make_rentcheck.py <id-A> <id-B> <out.mp4> [day-number]
Photos are expected in /home/claude/tiktok/rc/<id>.jpg
"""
import os as _os
ROOT = _os.environ.get("GGG_ROOT", _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))
CACHE = _os.environ.get("GGG_CACHE", "/tmp/ggg")

import json, sys, subprocess, os, tempfile
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageOps

W, H, FPS = 1080, 1920, 30
REVEAL = _os.environ.get("GGG_REVEAL") == "1"   # show the answer at the end (old style)
BG1, BG2 = (42, 31, 143), (27, 20, 100)
ORANGE, GREEN, YELLOW = (255, 138, 101), (61, 220, 151), (255, 201, 60)
INK, WHITE, SOFT = (26, 26, 46), (255, 255, 255), (217, 214, 245)
F = "/usr/share/fonts/truetype/google-fonts/ofl/"
HEAD, BOLD = F + "archivoblack/ArchivoBlack-Regular.ttf", F + "firasans/FiraSans-Bold.ttf"
PHOTOS = CACHE + "/rc/"
DATA = ROOT + "/data/rent-check/homes.json"

def font(p, s): return ImageFont.truetype(p, s)

def ctext(d, x, y, txt, f, fill, shadow=True, anchor="mm"):
    if shadow: d.text((x + 4, y + 5), txt, font=f, fill=(10, 8, 50), anchor=anchor)
    d.text((x, y), txt, font=f, fill=fill, anchor=anchor)

def fit(d, txt, path, size, maxw):
    while size > 30 and d.textlength(txt, font=font(path, size)) > maxw: size -= 2
    return font(path, size)

def background():
    g = np.linspace(0, 1, H)[:, None, None]
    arr = np.array(BG1) * (1 - g) + np.array(BG2) * g
    return Image.fromarray(np.repeat(arr, W, 1).astype("uint8"))

def ease(x): x = min(max(x, 0), 1); return 1 - (1 - x) ** 3

def main(ida, idb, out, day=None):
    homes = {h["id"]: h for h in json.load(open(DATA))["homes"]}
    A, B = homes[ida], homes[idb]
    win = 0 if A["rent_usd"] > B["rent_usd"] else 1
    gap = abs(A["rent_usd"] - B["rent_usd"])

    t_cd, t_rev, t_win, t_end, total = 4.5, 7.5, 8.8, 13.0, 16.0
    if not REVEAL: t_end, total = t_rev + 3.0, t_rev + 6.0
    sr = 24000; audio = np.zeros(int(total * sr), np.float32)
    def tone(t0, f, d, v):
        n = int(d * sr); tt = np.arange(n) / sr
        i = int(t0 * sr); audio[i:i + n] += (np.sin(2 * np.pi * f * tt) * np.exp(-tt * 14) * v).astype(np.float32)
    for j in range(3): tone(t_cd + j, 880, .25, .25)
    if REVEAL:
        for k in range(8): tone(t_rev + k * .12, 600 + k * 60, .08, .08)   # price count-up blips
        tone(t_win, 1320, .7, .3); tone(t_win + .09, 1760, .7, .2)
    else:
        tone(t_rev, 660, .5, .25)
    tmp = tempfile.mkdtemp(); wav = os.path.join(tmp, "a.wav"); sf.write(wav, audio, sr)

    PW, PH, X0 = 960, 470, 60
    cards = []
    for h, y in ((A, 300), (B, 850)):
        ph = ImageOps.fit(Image.open(PHOTOS + h["id"] + ".jpg").convert("RGB"), (PW, PH))
        mask = Image.new("L", (PW, PH), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, PW, PH], 36, fill=255)
        cards.append((h, y, ph, mask))

    bg = background()
    fTitle, fLab, fSm, fPrice = font(HEAD, 76), font(HEAD, 60), font(BOLD, 40), font(HEAD, 76)
    proc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-preset", "veryfast",
        "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", out], stdin=subprocess.PIPE)

    for fi in range(int(total * FPS)):
        t = fi / FPS
        im = bg.copy(); d = ImageDraw.Draw(im)
        if t >= t_end:
            ctext(d, W / 2, 640, "How well do you", font(HEAD, 70), WHITE)
            ctext(d, W / 2, 740, "know rent prices?", font(HEAD, 70), WHITE)
            ctext(d, W / 2, 900, "goodguessgames.com", font(HEAD, 74), ORANGE)
            ctext(d, W / 2, 1030, "Rent Check + 6 more daily games", fSm, SOFT, False)
            ctext(d, W / 2, 1100, "Free. No app. No sign-up.", fSm, SOFT, False)
            proc.stdin.write(im.tobytes()); continue
        ctext(d, W / 2, 130, "WHICH COSTS MORE?", fTitle, WHITE)
        if day: ctext(d, W / 2, 222, f"Rent Check · Day {day}", fSm, SOFT, False)
        for i, (h, y, ph, mask) in enumerate(cards):
            k = ease((t - 0.3 - i * 0.35) / 0.5)
            if k <= 0: continue
            off = int((1 - k) * (W if i == 0 else -W))
            x = X0 + off
            winner = REVEAL and t >= t_win and i == win
            loser = REVEAL and t >= t_win and i != win
            if winner: d.rounded_rectangle([x - 12, y - 12, x + PW + 12, y + PH + 12], 46, fill=GREEN)
            p = ph if not loser else Image.blend(ph, Image.new("RGB", ph.size, (27, 20, 100)), .45)
            im.paste(p, (x, y), mask)
            # letter badge
            d.rounded_rectangle([x + 24, y + 24, x + 120, y + 120], 26, fill=YELLOW if i == 0 else ORANGE)
            d.text((x + 72, y + 72), "AB"[i], font=fLab, fill=INK, anchor="mm")
            # label strip
            d.rounded_rectangle([x, y + PH - 130, x + PW, y + PH], 36, fill=(14, 10, 60))
            d.rectangle([x, y + PH - 130, x + PW, y + PH - 90], fill=(14, 10, 60))
            city = h["city"] if "," not in h["city"] or len(h["city"]) < 22 else h["city"].split(",")[0]
            d.text((x + 34, y + PH - 92), city, font=fit(d, city, HEAD, 52, PW - 68), fill=WHITE, anchor="lm")
            d.text((x + 34, y + PH - 38), h["type"][:44], font=fSm, fill=SOFT, anchor="lm")
            # price reveal
            if t >= t_rev and REVEAL:
                v = int(h["rent_usd"] * ease((t - t_rev) / 1.0))
                tag = f"${v:,}/mo"
                tw = d.textlength(tag, font=fPrice)
                bx = x + PW - tw - 70
                d.rounded_rectangle([bx, y + 24, x + PW - 24, y + 130], 30, fill=GREEN if winner else WHITE)
                d.text((bx + 23, y + 77), tag, font=fPrice, fill=INK, anchor="lm")
                if t >= t_rev + 1.0 and h["rent_local"] and not h["rent_local"].startswith("$"):
                    d.text((x + PW - 34, y + 160), h["rent_local"], font=fSm, fill=WHITE, anchor="rm",
                           stroke_width=3, stroke_fill=(10, 8, 50))
        yb = 1460
        if t < t_cd:
            if t > 1.4: ctext(d, W / 2, yb, "Comment A or B!", font(HEAD, 64), YELLOW)
        elif t < t_rev:
            ctext(d, W / 2, yb, str(3 - int(t - t_cd)), font(HEAD, 130), YELLOW)
        elif not REVEAL:
            ctext(d, W / 2, yb - 20, "Time's up!", font(HEAD, 66), YELLOW)
            ctext(d, W / 2, yb + 60, "Comment your answer", font(BOLD, 48), WHITE, False)
            ctext(d, W / 2, yb + 120, "Answer in our next post", fSm, SOFT, False)
        elif t >= t_win:
            ctext(d, W / 2, yb - 20, f"{'AB'[win]} costs more!", font(HEAD, 66), GREEN)
            msg = f"Only ${gap:,} apart" if gap < 400 else f"${gap:,} more a month"
            ctext(d, W / 2, yb + 62, msg, font(BOLD, 48), SOFT, False)
        proc.stdin.write(im.tobytes())
    proc.stdin.close(); proc.wait()
    credits = [A["credit"], B["credit"]]
    print(json.dumps({"out": out, "A": A["city"], "B": B["city"], "winner": "AB"[win], "gap": gap, "credits": credits,
                      "sources": [A["source"], B["source"]]}))

if __name__ == "__main__":
    main(*sys.argv[1:4], sys.argv[4] if len(sys.argv) > 4 else None)
