"""Shared drawing + encoding helpers for the newer quiz videos (Hivemind, How Many?, Which Came First?)."""
import os, subprocess, tempfile
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1080, 1920, 30
BG1, BG2 = (42, 31, 143), (27, 20, 100)
GREEN, YELLOW, RED = (43, 182, 115), (255, 201, 60), (229, 56, 59)
INK, WHITE, SOFT, CARD = (26, 26, 46), (255, 255, 255), (217, 214, 245), (243, 242, 250)
F = "/usr/share/fonts/truetype/google-fonts/ofl/"
HEAD, BOLD = F + "archivoblack/ArchivoBlack-Regular.ttf", F + "firasans/FiraSans-Bold.ttf"
REVEAL = os.environ.get("GGG_REVEAL") == "1"
N_GAMES = 7   # games on the site, for the end card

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
        else:
            if cur: lines.append(cur)
            cur = w
    return lines + [cur]

def fit_lines(d, txt, path, size, maxw, maxlines, minsize=30):
    while size > minsize:
        ls = wrap(d, txt, font(path, size), maxw)
        if len(ls) <= maxlines: return ls, font(path, size)
        size -= 2
    ls = wrap(d, txt, font(path, size), maxw)
    if len(ls) > maxlines: ls = ls[:maxlines]; ls[-1] = ls[-1].rstrip(".,;:") + "…"
    return ls, font(path, size)

def background():
    g = np.linspace(0, 1, H)[:, None, None]
    arr = np.array(BG1) * (1 - g) + np.array(BG2) * g
    return Image.fromarray(np.repeat(arr, W, 1).astype("uint8"))

def ease(x): x = min(max(x, 0), 1); return 1 - (1 - x) ** 3

class Audio:
    def __init__(self, total, sr=24000): self.sr = sr; self.a = np.zeros(int(total * sr) + sr, np.float32); self.total = total
    def tone(self, t0, f, d, v, decay=14):
        n = int(d * self.sr); tt = np.arange(n) / self.sr; i = int(t0 * self.sr)
        self.a[i:i + n] += (np.sin(2 * np.pi * f * tt) * np.exp(-tt * decay) * v).astype(np.float32)
    def save(self):
        p = os.path.join(tempfile.mkdtemp(), "a.wav"); sf.write(p, self.a[:int(self.total * self.sr)], self.sr); return p

def encoder(out, wav):
    return subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-preset", "veryfast",
        "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", out], stdin=subprocess.PIPE)

def countdown(d, n, p, y, accent):
    r = 100; cx = W / 2
    d.ellipse([cx - r, y - r, cx + r, y + r], fill=(60, 50, 150))
    d.pieslice([cx - r, y - r, cx + r, y + r], -90, -90 + 360 * p, fill=accent)
    d.ellipse([cx - r + 16, y - r + 16, cx + r - 16, y + r - 16], fill=BG2)
    ctext(d, cx, y, str(n), font(HEAD, 100), WHITE)

def times_up(d, y):
    ctext(d, W / 2, y - 30, "Time's up!", font(HEAD, 66), YELLOW)
    ctext(d, W / 2, y + 50, "Comment your answer", font(BOLD, 48), WHITE, False)
    ctext(d, W / 2, y + 110, "Answer in our next post", font(BOLD, 40), SOFT, False)

def end_card(d, line1, line2, game, accent):
    ctext(d, W / 2, 640, line1, font(HEAD, 70), WHITE)
    ctext(d, W / 2, 740, line2, font(HEAD, 70), WHITE)
    ctext(d, W / 2, 900, "goodguessgames.com", font(HEAD, 74), accent)
    ctext(d, W / 2, 1030, f"{game} + {N_GAMES - 1} more daily games", font(BOLD, 40), SOFT, False)
    ctext(d, W / 2, 1100, "Free. No app. No sign-up.", font(BOLD, 40), SOFT, False)
