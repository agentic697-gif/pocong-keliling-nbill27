"""Finish Pocong Keliling: join chunks, caption Lilita One 1-2 kata (kit G38,
tengah y~1300/1920), SFX prosedural horror (angin, jangkrik, lompatan, sting,
kicau fajar), loudness -14 LUFS. Timing kalimat dari silencedetect narasi.mp3."""
import sys, subprocess, glob, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

R, OUT = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
W_, H_, FPS, TOTAL = 1080, 1920, 30, 1590
SENT = [
    (0.00, 3.23, "Setiap tengah malam, pocong ini keliling kampung mengantar surat kematian."),
    (3.72, 6.14, "Isinya cuma satu kalimat: besok, giliranmu."),
    (6.63, 10.55, "Surat pertama jatuh di depan rumah Pak RT. Besoknya, bendera kuning berkibar."),
    (11.06, 15.75, "Surat kedua menyelinap di bawah pintu warung Bu Sari. Besoknya, warung itu tutup selamanya."),
    (16.22, 20.11, "Anak-anak bilang, kalau mendengar lompatan pelan di luar rumah, jangan pernah mengintip."),
    (20.61, 23.96, "Karena siapa pun yang membaca surat itu, tidak pernah sempat bercerita."),
    (24.45, 28.39, "Warga mulai mengunci pintu, menutup jendela, bahkan tidur sambil memegang sapu."),
    (28.85, 34.64, "Tapi pocong itu tidak pernah mengetuk. Ia hanya melompat pelan, dari gang ke gang, membawa satu surat terakhir."),
    (35.10, 38.32, "Di ujung kampung, ia berhenti di depan sebuah makam tua tanpa nama."),
    (38.79, 41.32, "Dengan tangan gemetar, ia membuka surat itu sendiri."),
    (41.74, 45.94, "Di dalamnya tertulis: besok, giliranmu. Akhirnya, tugasmu selesai."),
    (46.43, 52.60, "Untuk pertama kalinya setelah seratus tahun, pocong itu tersenyum... lalu rebah, dan tidak pernah keliling lagi."),
]
WORDS = []
for a, b, txt in SENT:
    ws = txt.split(); weights = np.array([len(w) + 2.2 for w in ws], float)
    edges = a + np.concatenate([[0], np.cumsum(weights) / weights.sum() * (b - a)])
    for w, x, y in zip(ws, edges[:-1], edges[1:]):
        WORDS.append((w, float(x), float(y)))
chunks_w, cur = [], []
for w, a, b in WORDS:
    if cur and (len(cur) == 2 or len(" ".join(x[0] for x in cur)) + len(w) > 13 or cur[-1][0][-1] in ".,!?"):
        chunks_w.append(cur); cur = []
    cur.append((w, a, b))
chunks_w.append(cur)
CAPS = [(" ".join(x[0] for x in c), c[0][1]) for c in chunks_w]
CAPS = [(t, a, CAPS[i + 1][1] if i + 1 < len(CAPS) else a + 0.9) for i, (t, a) in enumerate(CAPS)]

FONT = os.path.join(HERE, "LilitaOne.ttf")
font = ImageFont.truetype(FONT, 92)
cache = {}
def cap_img(txt):
    if txt not in cache:
        im = Image.new("RGBA", (W_, 210), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        d.text((W_ // 2 + 4, 109), txt, font=font, fill=(16, 10, 22, 160), anchor="mm", stroke_width=10, stroke_fill=(16, 10, 22, 160))
        im = im.filter(ImageFilter.GaussianBlur(4)); d = ImageDraw.Draw(im)
        d.text((W_ // 2, 105), txt, font=font, fill="white", anchor="mm", stroke_width=9, stroke_fill="#1E1424")
        a = np.asarray(im).astype(np.float32); cache[txt] = (a[..., :3], a[..., 3:] / 255)
    return cache[txt]
def caption(fr, t):
    for txt, a, b in CAPS:
        if a <= t < b:
            rgb, al = cap_img(txt); y0 = 1300 - 105
            fr[y0:y0 + 210] = fr[y0:y0 + 210] * (1 - al) + rgb * al
            break
    return fr

chunk_files = sorted(glob.glob(f"{R}/ch*.mp4"))
print("chunks", chunk_files); assert len(chunk_files) == 20, len(chunk_files)
def frames():
    for c in chunk_files:
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", c, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        while True:
            b = p.stdout.read(W_ * H_ * 3)
            if len(b) < W_ * H_ * 3: break
            yield np.frombuffer(b, np.uint8).reshape(H_, W_, 3)
        p.wait()
silent = os.path.join(HERE, "silent.mp4")
enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W_}x{H_}", "-r", str(FPS), "-i", "-",
                        "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", silent], stdin=subprocess.PIPE)
n = 0
for fr in frames():
    if n >= TOTAL: break
    out = caption(fr.astype(np.float32), n / FPS)
    enc.stdin.write(np.clip(out, 0, 255).astype(np.uint8).tobytes()); n += 1
enc.stdin.close(); assert enc.wait() == 0
print("video frames", n, "expected", TOTAL); assert n == TOTAL

# ---- SFX prosedural sendiri (numpy): angin malam, jangkrik, lompatan pocong,
# drone minor pelan, sting surat dibuka, kicau fajar di akhir
SR = 44100; DUR = TOTAL / FPS; N = int(DUR * SR) + SR
rng = np.random.default_rng(23); t = np.arange(N) / SR
def lp(x, k): return np.convolve(x, np.ones(k) / k, "same")
sfx = np.zeros(N)
noise = rng.standard_normal(N)
wind = lp(noise, 220) * (0.65 + 0.35 * np.sin(2 * np.pi * 0.11 * t)) * 2.2
sfx += wind * np.minimum(1, t / 1.5) * np.minimum(1, np.maximum(0, (DUR - t)) / 2 + 0.15)
# drone minor (A2+E3) sangat pelan, naik di twist
drone = (np.sin(2 * np.pi * 110 * t) + 0.6 * np.sin(2 * np.pi * 164.8 * t) + 0.35 * np.sin(2 * np.pi * 220 * t))
sfx += drone * 0.028 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.05 * t))
# jangkrik: pulsa 4.2kHz berkelompok
for start in np.arange(0.4, DUR - 3, 1.7):
    for k in range(4):
        i = int((start + k * 0.09 + rng.uniform(0, 0.2)) * SR); m = int(0.05 * SR)
        tt = np.arange(m) / SR
        sfx[i:i + m] += np.sin(2 * np.pi * 4200 * tt) * np.exp(-tt / 0.018) * 0.05
# lompatan pocong: thud pelan tiap ~1,31 dtk, berhenti sesudah f1460 (48,7 dtk)
for ht in np.arange(0.2, 48.6, 1.308):
    i = int(ht * SR); m = int(0.28 * SR); tt = np.arange(m) / SR
    sfx[i:i + m] += np.sin(2 * np.pi * (58 * tt + 14 * (1 - np.exp(-tt / 0.07)))) * np.exp(-tt / 0.11) * 0.5
# kertas surat dibuka (41,7 dtk) + sting minor
i = int(41.7 * SR); m = int(0.5 * SR); tt = np.arange(m) / SR
sfx[i:i + m] += (rng.standard_normal(m) - lp(rng.standard_normal(m), 8)) * np.exp(-tt / 0.16) * 0.35
for frq, g in [(220, 0.16), (261.6, 0.13), (329.6, 0.11), (440, 0.07)]:
    m = int(2.6 * SR); tt = np.arange(m) / SR
    sfx[i:i + m] += np.sin(2 * np.pi * frq * tt) * (1 - np.exp(-tt / 0.04)) * np.exp(-tt / 1.1) * g
# kicau fajar sesudah rebah (49,5 dtk+)
for start in [49.6, 50.4, 51.3, 52.0]:
    i = int(start * SR); m = int(0.32 * SR); tt = np.arange(m) / SR
    sfx[i:i + m] += np.sin(2 * np.pi * (2400 + 900 * np.sin(2 * np.pi * 9 * tt)) * tt) * np.exp(-tt / 0.12) * 0.06
sfx = np.clip(sfx, -0.9, 0.9)
sfx_wav = os.path.join(HERE, "sfx.wav")
import wave, struct
with wave.open(sfx_wav, "wb") as wf:
    wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR)
    wf.writeframes(struct.pack("<%dh" % N, *(sfx * 32767).astype(np.int16)))
# mix: VO di depan, SFX ~-14 dB di bawah, loudnorm -14 LUFS
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", silent, "-i", os.path.join(HERE, "narasi.mp3"), "-i", sfx_wav,
                "-filter_complex", "[1:a]aresample=44100,volume=1.0[vo];[2:a]volume=0.55[fx];[vo][fx]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-2:LRA=11[a]",
                "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
                "-t", str(DUR), "-movflags", "+faststart", OUT], check=True)
print("final", OUT)
