"""Make a vertical 'Guess the language' TikTok clip from a Say What? sentence.
Usage: python3 make_video.py <sentence-id> <out.mp4> [episode-number]
"""
import os as _os
ROOT = _os.environ.get("GGG_ROOT", _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))
CACHE = _os.environ.get("GGG_CACHE", "/tmp/ggg")

import json, sys, random, subprocess, math, os, tempfile
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont
from kokoro_onnx import Kokoro

W, H, FPS = 1080, 1920, 30
REVEAL = _os.environ.get("GGG_REVEAL") == "1"   # show the answer at the end (old style)
BG1, BG2 = (42, 31, 143), (27, 20, 100)
ACCENT = (79, 195, 247)
TILE = [(255, 201, 60), (61, 220, 151), (255, 138, 101), (79, 195, 247)]
GREEN, RED, INK, WHITE = (61, 220, 151), (255, 99, 99), (26, 26, 46), (255, 255, 255)
F = "/usr/share/fonts/truetype/google-fonts/ofl/"
HEAD = F + "archivoblack/ArchivoBlack-Regular.ttf"
BOLD = F + "firasans/FiraSans-Bold.ttf"
CJK = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
TTS = CACHE + "/tts/"

# language -> (name, family, kokoro voice, kokoro lang)
LANGS = {
    "es": ("Spanish", "romance", "ef_dora", "es"),
    "pt": ("Portuguese", "romance", "pf_dora", "pt-br"),
    "fr": ("French", "romance", "ff_siwis", "fr-fr"),
    "it": ("Italian", "romance", "if_sara", "it"),
    "hi": ("Hindi", "south", "hf_alpha", "hi"),
    "ja": ("Japanese", "eastasia", "jf_alpha", "ja"),
    "zh": ("Mandarin", "eastasia", "zf_xiaoxiao", "cmn"),
}
DISTRACT = {  # plausible wrong answers by family
    "romance": ["Spanish", "Portuguese", "Italian", "French", "Romanian", "Catalan"],
    "eastasia": ["Mandarin", "Japanese", "Korean", "Cantonese", "Vietnamese"],
    "south": ["Hindi", "Urdu", "Bengali", "Punjabi", "Tamil"],
}

def font(p, s): return ImageFont.truetype(p, s)

def rr(d, box, r, fill, outline=None, w=0):
    d.rounded_rectangle(box, r, fill=fill, outline=outline, width=w)

def ctext(d, y, txt, f, fill, shadow=True):
    tw = d.textlength(txt, font=f)
    if shadow: d.text(((W - tw) / 2 + 4, y + 6), txt, font=f, fill=(10, 8, 50))
    d.text(((W - tw) / 2, y), txt, font=f, fill=fill)

def wrap(d, txt, f, maxw):
    words, lines, cur = (list(txt) if " " not in txt else txt.split(" ")), [], ""
    sep = "" if " " not in txt else " "
    for w in words:
        t = (cur + sep + w) if cur else w
        if d.textlength(t, font=f) <= maxw: cur = t
        else: lines.append(cur); cur = w
    lines.append(cur); return lines

def background():
    g = np.linspace(0, 1, H)[:, None]
    arr = (np.array(BG1) * (1 - g) + np.array(BG2) * g)[:, None, :].repeat(W, 1)
    return Image.fromarray(arr.astype("uint8").transpose(0, 1, 2).reshape(H, W, 3))

def main(sid, out, ep=None):
    data = json.load(open(ROOT + "/data/say-what/sentences.json"))
    s = next(x for x in data["sentences"] if x["id"] == sid)
    name, fam, voice, klang = LANGS[s["lang"]]
    rnd = random.Random(sid)
    wrong = [n for n in DISTRACT[fam] if n != name]
    rnd.shuffle(wrong)
    choices = wrong[:3] + [name]; rnd.shuffle(choices)
    correct = choices.index(name)

    # --- audio: sentence twice ---
    k = Kokoro(TTS + "kokoro.onnx", TTS + "voices.bin")
    clip, sr = k.create(s["text"], voice=voice, speed=0.9, lang=klang)
    dur = len(clip) / sr
    t_play1 = 2.4; t_play2 = t_play1 + dur + 0.9
    t_count = t_play2 + dur + 0.6           # 3-2-1 countdown
    t_reveal = t_count + 3.0
    t_end = t_reveal + (4.0 if REVEAL else 3.0)
    total = t_end + 3.0
    audio = np.zeros(int(total * sr), dtype=np.float32)
    for t0 in (t_play1, t_play2):
        i = int(t0 * sr); audio[i:i + len(clip)] += clip
    # soft ticks for countdown + ding for reveal
    def tone(t0, f, d, v):
        n = int(d * sr); tt = np.arange(n) / sr
        w = np.sin(2 * np.pi * f * tt) * np.exp(-tt * 18) * v
        i = int(t0 * sr); audio[i:i + n] += w.astype(np.float32)
    for j in range(3): tone(t_count + j, 880, .25, .25)
    if REVEAL: tone(t_reveal, 1320, .6, .3); tone(t_reveal + .08, 1760, .6, .2)
    else: tone(t_reveal, 660, .5, .25)
    tmp = tempfile.mkdtemp(); wav = os.path.join(tmp, "a.wav"); sf.write(wav, audio, sr)

    bg = background()
    fH, fQ, fC, fS, fSm = font(HEAD, 96), font(HEAD, 70), font(HEAD, 64), font(BOLD, 50), font(BOLD, 42)
    fT = font(CJK if s["lang"] in ("ja", "zh") else BOLD, 58)
    letters = "ABCD"

    proc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-preset", "veryfast",
        "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", out], stdin=subprocess.PIPE)

    nfr = int(total * FPS)
    for fi in range(nfr):
        t = fi / FPS
        im = bg.copy(); d = ImageDraw.Draw(im)
        if t >= t_end:  # end card
            ctext(d, 560, "Play a new one", fQ, WHITE)
            ctext(d, 660, "every day at", fQ, WHITE)
            ctext(d, 820, "goodguessgames.com", font(HEAD, 74), ACCENT)
            ctext(d, 980, "Say What? + 6 more daily games", fSm, (217, 214, 245), False)
            ctext(d, 1080, "Free. No app. No sign-up.", fSm, (217, 214, 245), False)
            proc.stdin.write(im.tobytes()); continue
        # header
        ctext(d, 110, "GUESS THE", fH, WHITE)
        ctext(d, 220, "LANGUAGE", fH, ACCENT)
        if ep: ctext(d, 350, f"Day {ep}", fSm, (217, 214, 245), False)
        # speaker badge (pulses while speaking)
        speaking = (t_play1 <= t < t_play1 + dur) or (t_play2 <= t < t_play2 + dur)
        cx, cy = W // 2, 540
        pr = 120 + (12 * math.sin(t * 14) if speaking else 0)
        if speaking:
            for ring in (1.5, 1.28):
                d.ellipse([cx - pr * ring, cy - pr * ring, cx + pr * ring, cy + pr * ring], outline=ACCENT, width=6)
        d.ellipse([cx - pr, cy - pr, cx + pr, cy + pr], fill=ACCENT)
        # speaker glyph
        d.rectangle([cx - 55, cy - 25, cx - 25, cy + 25], fill=INK)
        d.polygon([(cx - 25, cy - 25), (cx + 15, cy - 60), (cx + 15, cy + 60), (cx - 25, cy + 25)], fill=INK)
        for rad in (40, 70):
            d.arc([cx + 15 - rad, cy - rad, cx + 15 + rad, cy + rad], -45, 45, fill=INK, width=12)
        # choices
        y0 = 730
        for i, c in enumerate(choices):
            y = y0 + i * 140
            show = t >= 0.6 + i * 0.15
            if not show: continue
            col, txtc = WHITE, INK
            if t >= t_reveal and REVEAL:
                col = GREEN if i == correct else (90, 84, 160)
                txtc = INK if i == correct else (190, 186, 230)
            rr(d, [110, y + 8, W - 110, y + 128], 34, (10, 8, 50))
            rr(d, [110, y, W - 110, y + 120], 34, col)
            rr(d, [135, y + 18, 219, y + 102], 24, TILE[i] if t < t_reveal or i == correct or not REVEAL else (120, 114, 185))
            d.text((177, y + 60), letters[i], font=fC, fill=INK, anchor="mm")
            d.text((250, y + 60), c, font=fC, fill=txtc, anchor="lm")
        # countdown / prompt
        yb = 1330
        if t < t_count:
            ctext(d, yb, "Comment your guess!", fS, (217, 214, 245), False)
        elif t < t_reveal:
            n = 3 - int(t - t_count)
            ctext(d, yb - 30, str(n), font(HEAD, 130), (255, 201, 60))
        elif not REVEAL:
            ctext(d, yb - 20, "Time's up!", fQ, (255, 201, 60))
            ctext(d, yb + 90, "Comment your answer", fS, WHITE, False)
            ctext(d, yb + 160, "Answer in our next post", fSm, (217, 214, 245), False)
        else:
            ctext(d, yb - 20, f"It's {name}!", fQ, GREEN)
            lines = wrap(d, s["text"], fT, W - 220)
            yy = yb + 80
            for ln in lines[:2]:
                ctext(d, yy, ln, fT, WHITE, False); yy += 72
            for ln in wrap(d, '"' + s["english"] + '"', fSm, W - 220)[:2]:
                ctext(d, yy + 6, ln, fSm, (217, 214, 245), False); yy += 56
        proc.stdin.write(im.tobytes())
    proc.stdin.close(); proc.wait()
    print(json.dumps({"out": out, "lang": name, "choices": choices, "seconds": round(total, 1), "text": s["text"], "english": s["english"]}))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
