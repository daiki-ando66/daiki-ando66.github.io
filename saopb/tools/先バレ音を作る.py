# 先バレ音を一から合成する（ボタンが震えて、機械どうしがガガガッとぶつかる音）。使い方：python3 先バレ音を作る.py  → ../snd/saki_hold.mp3・saki_lamp.mp3
#   numpy・scipy・ffmpeg が要る。録音や他の台の音は使っていない
import numpy as np, subprocess, os
from scipy.signal import butter, sosfilt
SR = 44100; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'snd')
METAL = [(415, 1), (690, .8), (1130, .9), (1720, .8), (2480, .65), (3390, .5), (4760, .35)]      # 金属の響き（きれいに割り切れない高さを混ぜる）
band = lambda x, lo, hi: sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)

def hit(r, power, ring, pitch=1.0):                                    # 1回ぶつかる音：カチッ（雑音）＋金属の響き＋下の重さ
    n = int(SR * (ring * 5 + .05)); t = np.arange(n) / SR
    click = band(r.standard_normal(n), 900, 7500) * np.exp(-t / .007) * 1.5
    body = sum(a * np.sin(2 * np.pi * f * pitch * r.uniform(.985, 1.015) * t + r.uniform(0, 6.28)) * np.exp(-t / (ring * (700 / f) ** .35)) for f, a in METAL) * .42
    low = np.sin(2 * np.pi * (95 * t + 55 * .02 * (1 - np.exp(-t / .02)))) * np.exp(-t / max(.03, ring * .7)) * .9
    return (click + body + low) * power

def build(sec, plan, seed):                                             # plan＝[時刻, 強さ, 響き, 高さ] の並び
    r = np.random.default_rng(seed); x = np.zeros(int(SR * sec))
    for at, p, ring, pitch in plan:
        h = hit(r, p, ring, pitch); i = int(at * SR); m = min(len(h), len(x) - i); x[i:i + m] += h[:m]
    return x

def motor(x, a, b, rate, g):                                            # 震えるモーター（ブブブ）を a〜b 秒に重ねる
    i, j = int(a * SR), int(b * SR); t = np.arange(j - i) / SR; am = .5 + .5 * np.sign(np.sin(2 * np.pi * rate * t)); s = np.sign(np.sin(2 * np.pi * 118 * t)) * am
    x[i:j] += band(s, 90, 2200) * g * np.minimum(1, np.minimum(t / .01, (b - a - t) / .03))

def save(name, x):
    x = np.tanh(x * 1.6); x /= np.abs(x).max(); n = int(SR * .04); x[-n:] *= np.linspace(1, 0, n); raw = (x * .93 * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '128k', '-map_metadata', '-1', os.path.join(OUT, name + '.mp3')], input=raw, check=True)

r = np.random.default_rng(7); RATE = 23                                 # 1秒に23回ぶつかる
def rattle(a, b, p0, p1, pitch=1.0): n = int((b - a) * RATE); return [(a + k / RATE + r.uniform(-.003, .003), (p0 + (p1 - p0) * k / n) * r.uniform(.8, 1.1), .022, pitch * (1.0 if k % 2 else 1.12)) for k in range(n)]
# 保留の先バレ：ガッ！ → ガガガガガガ（だんだん強く） → ガコンッ！
x = build(1.45, [(0.0, 1.25, .045, 1)] + rattle(.06, .74, .55, .95) + [(.79, 1.7, .11, .86), (.835, 1.1, .09, 1.05)], 1); motor(x, .02, .77, RATE, .34); save('saki_hold', x)
# ランプの先バレ：短く2回。ガガガッ・ガガガッ → ガンッ
x = build(1.05, [(0.0, 1.1, .035, 1.15)] + rattle(.05, .22, .8, .9, 1.15) + [(.31, 1.1, .035, 1.15)] + rattle(.36, .53, .85, 1, 1.15) + [(.6, 1.5, .09, 1.02)], 2); motor(x, .01, .23, RATE, .3); motor(x, .32, .55, RATE, .3); save('saki_lamp', x)
