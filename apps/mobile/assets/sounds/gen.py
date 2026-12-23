"""Oyunun bütün sesleri burada matematikle üretilir — hazır kayıt yok, telif yok.

    python gen.py            # numpy, scipy ve ffmpeg gerekir → *.mp3
    python gen.py howl       # yalnızca adı verilenler
"""
import subprocess
import sys

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
rng = np.random.default_rng(7)
TAU = 2 * np.pi


def t(sec):
    return np.arange(int(sec * SR)) / SR


def noise(sec):
    return rng.standard_normal(int(sec * SR))


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x)


def env(sec, a=0.01, r=0.1, curve=1.0):
    """Yumuşak giriş/çıkış zarfı."""
    n = int(sec * SR)
    e = np.ones(n)
    na, nr = min(n, max(1, int(a * SR))), min(n, max(1, int(r * SR)))
    e[:na] *= np.linspace(0, 1, na) ** curve
    e[-nr:] *= np.linspace(1, 0, nr) ** curve
    return e


def decay(sec, tau):
    return np.exp(-t(sec) / tau)


def osc(freq, sec=None, shape='sin'):
    """freq sabit ya da dizi (kayan perde)."""
    f = np.full(int(sec * SR), float(freq)) if np.isscalar(freq) else freq
    ph = TAU * np.cumsum(f) / SR
    if shape == 'saw':
        return sum(np.sin(k * ph) / k for k in range(1, 14))
    return np.sin(ph)


def mix(total, *parts):
    """parts: (başlangıç sn, sinyal, kazanç, sağ-sol -1..1)"""
    out = np.zeros((int(total * SR), 2))
    for at, sig, g, pan in parts:
        i = int(at * SR)
        n = min(len(sig), len(out) - i)
        if n <= 0:
            continue
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        out[i : i + n, 0] += sig[:n] * g * l * 1.414
        out[i : i + n, 1] += sig[:n] * g * r * 1.414
    return out


def reverb(x, size=1.6, wet=0.3, dark=3500):
    n = int(size * SR)
    ir = np.stack([filt(rng.standard_normal(n), 'low', dark) for _ in range(2)], 1)
    ir *= np.exp(-np.arange(n) / SR / (size / 5))[:, None]
    ir /= np.sqrt((ir**2).sum(0))
    w = np.stack([fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in range(2)], 1)
    return x * (1 - wet * 0.4) + w * wet


def bell(f, sec, tau=1.4):
    """Kilise çanı: uyumsuz kısmi sesler."""
    parts = [(0.5, 1, 1.0), (1, 0.8, 0.9), (1.19, 0.5, 0.6), (1.5, 0.35, 0.5), (2, 0.45, 0.45), (2.74, 0.25, 0.3), (3.76, 0.14, 0.2)]
    s = sum(a * osc(f * m, sec) * decay(sec, tau * d) for m, a, d in parts)
    return s * env(sec, 0.003, 0.2)


def pluck(f, sec, tau=0.5):
    s = osc(f, sec) + 0.35 * osc(f * 2, sec) * decay(sec, tau * 0.5) + 0.12 * osc(f * 3.01, sec) * decay(sec, tau * 0.25)
    return s * decay(sec, tau) * env(sec, 0.002, 0.05)


def phone(s, amt=0.55):
    """Telefon hoparlörü ~200 Hz altını çalamaz: pes vuruşa duyulur üst tonlar ekler."""
    k = np.abs(s).max() or 1
    h = np.tanh(3.5 * s / k + 0.5) - np.tanh(0.5)
    return s + amt * k * filt(h, 'band', [150, 900])


def boom(sec=1.6, f0=110, f1=38, tau=0.45):
    f = f1 + (f0 - f1) * np.exp(-t(sec) / 0.06)
    return phone(osc(f) * decay(sec, tau) * env(sec, 0.002, 0.2), 1.1) + 0.25 * filt(noise(sec), 'low', 260) * decay(sec, 0.09)


def howl(sec, base):
    """Kurt: yükselen, uzayan, sonda düşen ses; titreme + ağız rezonansı."""
    x = np.linspace(0, 1, int(sec * SR))
    f = base * np.interp(x, [0, 0.12, 0.3, 0.68, 0.88, 1], [0.62, 0.86, 1.32, 1.27, 1.02, 0.7])
    f = f * (1 + 0.012 * np.sin(TAU * 5.2 * t(sec)[: len(x)]) * np.clip(x * 3 - 0.6, 0, 1))
    ph = TAU * np.cumsum(f) / SR
    s = np.sin(ph) + 0.42 * np.sin(2 * ph) + 0.16 * np.sin(3 * ph) + 0.06 * np.sin(4 * ph)
    s += 0.10 * filt(noise(sec), 'band', [base * 1.1, base * 3])[: len(s)]
    return s * np.interp(x, [0, 0.1, 0.32, 0.7, 1], [0, 0.55, 1, 0.8, 0]) ** 1.2


def wind(sec, lo=180, hi=700):
    n = filt(noise(sec), 'band', [lo, hi])
    x = t(sec)
    return n * (0.6 + 0.4 * np.sin(TAU * x / sec * 2 + 1)) * (0.8 + 0.2 * np.sin(TAU * x / sec * 5))


def whoosh(sec, lo, hi, peak=0.5):
    """Bant geçiren gürültü; frekans yukarı kayar."""
    n = noise(sec)
    k = 12
    out = np.zeros_like(n)
    x = np.linspace(0, 1, len(n))
    for i in range(k):
        c = lo * (hi / lo) ** (i / (k - 1))
        out += filt(n, 'band', [c * 0.8, min(c * 1.25, SR / 2 - 100)]) * np.exp(-(((x - i / (k - 1)) / 0.16) ** 2))
    return out * np.exp(-(((x - peak) / 0.28) ** 2))


def chirp(f, sec=0.09, bend=1.25):
    x = np.linspace(0, 1, int(sec * SR))
    return osc(f * (1 + (bend - 1) * np.sin(np.pi * x))) * np.sin(np.pi * x) ** 2


def night():
    parts = [(0, wind(6.2) * env(6.2, 1.2, 2), 0.32, 0)]
    parts += [(0.45, howl(3.1, 330), 0.5, -0.25), (2.7, howl(2.4, 395), 0.17, 0.6), (0, boom(2.2, 70, 34, 0.8), 0.45, 0)]
    return reverb(mix(6.2, *parts), 2.6, 0.55, 2600) * env(6.2, 0.01, 1.4)[:, None]


def nightloop():
    """Cırcır böcekleri + rüzgâr; baş ve son çapraz geçişle birleşir (dikişsiz döngü)."""
    sec, x = 18, 2
    parts = [(0, wind(sec, 140, 480), 0.30, 0)]
    for f, pan, rate, off in ((4300, -0.6, 1.35, 0.2), (4750, 0.55, 1.7, 0.6), (3900, 0.1, 2.3, 1.1)):
        at = off
        while at < sec - 0.6:
            trill = np.concatenate([chirp(f * (1 + rng.uniform(-0.01, 0.01)), 0.028, 1.02) for _ in range(rng.integers(6, 12))])
            parts.append((at, trill, 0.05 * rng.uniform(0.5, 1), pan))
            at += rate * rng.uniform(0.75, 1.4)
    s = mix(sec, *parts)
    n = x * SR
    w = np.linspace(0, 1, n)[:, None]
    head = s[:n] * np.sqrt(w) + s[-n:] * np.sqrt(1 - w)
    return np.concatenate([head, s[n:-n]])


def dawn():
    parts = [(0, bell(392, 4.6), 0.34, -0.1), (1.05, bell(392, 3.5), 0.26, 0.1)]
    for f, a in ((196, 0.10), (293.7, 0.08), (392, 0.07), (493.9, 0.05)):
        parts.append((0, osc(f, 4.6) * env(4.6, 1.4, 1.8), a, 0))
    at = 0.35
    while at < 3.6:
        f, pan = rng.uniform(2600, 4200), rng.uniform(-0.8, 0.8)
        for k in range(rng.integers(2, 5)):
            parts.append((at + k * 0.11, chirp(f * rng.uniform(0.92, 1.1), 0.085, rng.uniform(1.1, 1.4)), 0.085, pan))
        at += rng.uniform(0.3, 0.65)
    return reverb(mix(4.6, *parts), 1.8, 0.35, 5000)


def death():
    parts = []
    for k in range(16):  # yarasa kanatları
        parts.append((0.03 + k * 0.052 + rng.uniform(0, 0.012), whoosh(0.07, 500, 1500), 0.32 * (0.4 + k / 16), np.sin(k * 0.9) * 0.8))
    for k, at in enumerate((0.95, 1.04, 1.13)):  # üç pençe
        parts.append((at, whoosh(0.16, 1400, 7500, 0.35), 1.1, -0.5 + k * 0.5))
    parts.append((1.13, boom(2.4, 130, 34, 0.7), 1.0, 0))
    for f, pan in ((110, -0.5), (116.5, 0.5), (164.8, -0.2), (233.1, 0.3)):  # gergin yaylılar
        parts.append((1.1, filt(osc(f, 2.7, 'saw'), 'low', 1100) * env(2.7, 0.05, 2.2, 1.4), 0.15, pan))
    return reverb(mix(3.9, *parts), 2.0, 0.4, 3200)


def saved():
    parts = []
    for k, f in enumerate((261.6, 329.6, 392, 523.3, 659.3, 784)):
        parts.append((k * 0.11, pluck(f, 2.2, 0.75), 0.30, -0.6 + k * 0.24))
    parts += [(0.6, osc(f, 2.1) * env(2.1, 0.5, 1.4), 0.07, 0) for f in (261.6, 392, 523.3)]
    return reverb(mix(2.9, *parts), 1.6, 0.38, 6000)


def vote():
    parts = [(at, boom(1.6, 120, 48, 0.4), g, 0) for at, g in ((0, 0.75), (0.42, 0.55), (0.84, 1.0))]
    for f in (73.4, 110, 146.8):
        parts.append((0.84, filt(osc(f, 1.7, 'saw'), 'low', 620) * env(1.7, 0.06, 1.3), 0.16, 0))
    return reverb(mix(2.7, *parts), 1.6, 0.32, 2400)


def heart():
    lub = phone(osc(62 + 50 * np.exp(-t(0.28) / 0.03)) * decay(0.28, 0.07) * env(0.28, 0.004, 0.08), 1.6)
    return mix(0.62, (0.0, lub, 1.0, 0), (0.2, lub, 0.68, 0))


def lock():
    s = boom(0.4, 210, 75, 0.07) + 0.35 * filt(noise(0.4), 'band', [600, 2400]) * decay(0.4, 0.015)
    return reverb(mix(0.5, (0, s, 0.9, 0)), 0.4, 0.2)


def banish():
    parts, at, gap, k = [], 0.0, 0.10, 0
    while at < 1.35:  # hızlanan trampet
        hit = filt(noise(0.12), 'band', [180, 1900]) * decay(0.12, 0.03) + boom(0.12, 180, 90, 0.04)
        parts.append((at, hit, 0.12 + 0.34 * (at / 1.35) ** 1.6, 0.25 * (-1) ** k))
        at += gap
        gap *= 0.955
        k += 1
    slam = boom(1.9, 160, 40, 0.5) + 0.8 * filt(noise(1.9), 'low', 1300) * decay(1.9, 0.06)
    creak = osc(180 + 60 * np.sin(np.linspace(0, 9, int(0.5 * SR)) ** 1.5), None, 'saw') * env(0.5, 0.1, 0.1)
    parts += [(1.05, filt(creak, 'band', [300, 1500]), 0.10, 0.2), (1.55, slam, 1.0, 0)]
    return reverb(mix(3.5, *parts), 2.2, 0.42, 2800)


def shot():
    string = osc(150 * np.exp(-t(0.35) / 0.25), None, 'saw') * decay(0.35, 0.05)
    thud = boom(0.6, 260, 80, 0.09) + 0.6 * filt(noise(0.6), 'band', [900, 4000]) * decay(0.6, 0.02)
    return reverb(mix(1.4, (0, string, 0.4, -0.6), (0.02, whoosh(0.22, 700, 5200, 0.4), 0.9, 0), (0.22, thud, 0.95, 0.5)), 1.0, 0.3)


def card():
    return mix(0.42, (0, whoosh(0.34, 700, 4200, 0.45), 0.75, 0), (0.24, pluck(880, 0.16, 0.05), 0.12, 0))


def pop():
    f = 420 + 520 * np.linspace(0, 1, int(0.11 * SR)) ** 0.6
    return mix(0.14, (0, osc(f) * np.sin(np.linspace(0, np.pi, len(f))) ** 1.2, 0.6, 0))


def tick():
    return mix(0.09, (0, pluck(1150, 0.08, 0.015) + 0.4 * pluck(2300, 0.08, 0.008), 0.5, 0))


def win_village():
    parts = []
    for bar, chord in enumerate(((261.6, 329.6, 392), (349.2, 440, 523.3), (392, 493.9, 587.3), (523.3, 659.3, 784))):
        at = bar * 0.62
        for k, f in enumerate(chord):
            parts.append((at, filt(osc(f, 1.9, 'saw'), 'low', 2200) * env(1.9, 0.03, 1.3), 0.075, -0.4 + 0.4 * k))
            parts.append((at + 0.05 * k, pluck(f * 2, 1.4, 0.5), 0.16, 0.4 - 0.4 * k))
        parts.append((at, boom(0.9, 110, 55, 0.2), 0.42, 0))
    parts += [(1.86, bell(523.3, 3.1), 0.30, -0.3), (2.35, bell(659.3, 2.6), 0.22, 0.3), (2.84, bell(784, 2.1), 0.2, 0)]
    return reverb(mix(5.0, *parts), 2.0, 0.36, 5200) * env(5.0, 0.002, 0.9)[:, None]


def organ(f, sec):
    s = sum(a * osc(f * m, sec) for m, a in ((0.5, 0.5), (1, 1), (2, 0.6), (3, 0.28), (4, 0.3), (6, 0.12), (8, 0.1)))
    return s * env(sec, 0.02, 0.12) * (1 + 0.05 * np.sin(TAU * 6 * t(sec)))


def win_vampire():
    parts = []
    line = ((0, 293.7, 0.16), (0.16, 349.2, 0.16), (0.32, 440, 0.16), (0.48, 587.3, 0.55), (1.08, 554.4, 0.16), (1.24, 466.2, 0.16), (1.40, 392, 0.16), (1.56, 440, 0.5))
    parts += [(a, organ(f, d + 0.06), 0.16, 0) for a, f, d in line]
    for f in (73.4, 146.8, 174.6, 220, 293.7):
        parts.append((2.1, organ(f, 2.6), 0.10, 0))
    parts += [(2.1, boom(2.4, 100, 34, 0.8), 0.8, 0), (2.9, howl(1.9, 300), 0.12, 0.5)]
    return reverb(mix(5.2, *parts), 2.8, 0.45, 3200) * env(5.2, 0.002, 1.0)[:, None]


def win_jester():
    """Müzik kutusu valsi + kıkırdama."""
    parts, beat = [], 0.2
    tune = (784, 740, 784, 988, 784, 659.3, 698.5, 659.3, 698.5, 880, 698.5, 587.3, 659.3, 784, 988, 1318.5)
    for k, f in enumerate(tune):
        parts.append((k * beat, pluck(f, 0.9, 0.28) + 0.3 * pluck(f * 2.76, 0.9, 0.06), 0.30, 0.3 * np.sin(k)))
    for bar, (root, a, b) in enumerate(((261.6, 329.6, 392), (261.6, 329.6, 392), (293.7, 349.2, 440), (293.7, 349.2, 440), (196, 293.7, 349.2))):
        parts.append((bar * 3 * beat, pluck(root / 1, 0.6, 0.2), 0.22, -0.4))
        parts += [((bar * 3 + q) * beat, pluck(a, 0.4, 0.09) + pluck(b, 0.4, 0.09), 0.13, 0.4) for q in (1, 2)]
    for k in range(7):  # hı-hı-hı
        f = 620 * 0.94**k * (1 + 0.25 * np.exp(-t(0.11) / 0.03))
        ha = (osc(f) + 0.5 * osc(f * 2) + 0.25 * osc(f * 3)) * env(0.11, 0.012, 0.07) + 0.12 * filt(noise(0.11), 'band', [900, 2600]) * env(0.11, 0.004, 0.09)
        parts.append((3.2 + k * 0.145, ha, 0.24, 0.5 * np.sin(k * 1.4)))
    return reverb(mix(4.9, *parts), 1.3, 0.3, 6000) * env(4.9, 0.002, 0.4)[:, None]


# ad → (üretici, tepe düzeyi, mp3 kbit/sn)
SOUNDS = {
    'night': (night, 0.80, 96), 'nightloop': (nightloop, 0.30, 64), 'dawn': (dawn, 0.70, 96),
    'death': (death, 0.92, 96), 'saved': (saved, 0.65, 96), 'vote': (vote, 0.85, 96),
    'heart': (heart, 0.80, 64), 'lock': (lock, 0.70, 64), 'banish': (banish, 0.92, 96),
    'shot': (shot, 0.85, 96), 'card': (card, 0.45, 64), 'pop': (pop, 0.45, 64), 'tick': (tick, 0.40, 64),
    'win_village': (win_village, 0.80, 96), 'win_vampire': (win_vampire, 0.80, 96), 'win_jester': (win_jester, 0.75, 96),
}

if __name__ == '__main__':
    for name in sys.argv[1:] or SOUNDS:
        make, peak, kbit = SOUNDS[name]
        s = make()
        s = np.tanh(s / np.abs(s).max() * 1.3)
        s = s / np.abs(s).max() * peak
        pcm = (s * 32767).astype('<i2').tobytes()
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', f'{kbit}k', f'{name}.mp3'], input=pcm, check=True)
        print(f'{name:12s} {len(s) / SR:5.2f} sn  rms {20 * np.log10(np.sqrt((s**2).mean())):6.1f} dB')
