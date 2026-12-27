# small tools for making sound: everything is worked out from noise, tones and struck bodies
import numpy as np, subprocess, os
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve
RATE = 48000
rng = np.random.default_rng(5)
def noise(n, ch=2): return rng.standard_normal((n, ch))
def band(x, lo, hi, order=2):
    if lo and hi: s = butter(order, [lo, min(hi, RATE * .49)], 'band', fs=RATE, output='sos')
    elif lo: s = butter(order, lo, 'high', fs=RATE, output='sos')
    else: s = butter(order, hi, 'low', fs=RATE, output='sos')
    return sosfilt(s, x, axis=0)
def at(points, t): return np.interp(t, [p[0] for p in points], [p[1] for p in points])
def smooth(a, b, x): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def slow(n, hz):
    # a level that wanders, between about -1 and 1
    k = max(4, int(n / RATE * hz) + 4); p = rng.standard_normal(k); x = np.linspace(0, k - 1.001, n); i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); return (p[i] * (1 - f) + p[np.minimum(i + 1, k - 1)] * f) * .7
def pan(x, p):
    # constant power, and the far ear hears it a touch later and duller
    p = np.clip(p, -1, 1); a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
def struck(tones, seconds, loose=.0):
    n = int(seconds * RATE); t = np.arange(n) / RATE; y = np.zeros(n)
    for hz, a, d in tones: y += np.sin(2 * np.pi * hz * (1 + loose * rng.standard_normal()) * t + rng.uniform(0, 6.28)) * a * np.exp(-t / d)
    return y * np.minimum(1, t / .0006)
def put(out, x, when, gain=1.):
    i = int(when * RATE); x = x if x.ndim == 2 else np.stack([x, x], 1); n = min(len(x), len(out) - i)
    if n > 0 and i >= 0: out[i:i + n] += x[:n] * gain
def room(seconds, bright, early=()):
    # an answer of a place: a few first reflections, then a tail that loses its highs
    n = int(seconds * RATE); t = np.arange(n) / RATE; h = noise(n) * np.exp(-t * 6.9 / seconds)[:, None]; lo = band(h, None, bright * .35); hi = band(h, None, bright); w = np.exp(-t * 9 / seconds)[:, None]; h = hi * w + lo * (1 - w); h[:int(.004 * RATE)] = 0
    for d, g in early: h[int(d * RATE)] += g * np.array([1, .8]) * 6
    return h / np.sqrt((h ** 2).sum(0))
def wet(x, h, mix): return x + fftconvolve(x, h, axes=0)[:len(x)] * mix
def save(x, path, how, lufs=None, peak=.89):
    # how: what the mp3 encoder is told about quality and rate
    x = x - x.mean(0); m = np.abs(x).max()
    raw = path + '.f32'; (x.astype('<f4')).tofile(raw); src = ['-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', raw]
    gain = 0.
    if lufs is not None:
        e = subprocess.run(['ffmpeg', '-hide_banner', *src, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr; now = float(e.rsplit('I:', 1)[1].split('LUFS')[0]); gain = lufs - now
    if 20 * np.log10(m) + gain > 20 * np.log10(peak): print('limited by', round(20 * np.log10(m) + gain - 20 * np.log10(peak), 1), 'dB')
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', *src, '-af', f'volume={gain}dB,alimiter=limit={peak}:attack=4:release=80:level=false', '-c:a', 'libmp3lame', *how.split(), path], check=True); os.remove(raw)
    e = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr; s = e.rsplit('Summary', 1)[1].split(); print(os.path.basename(path), os.path.getsize(path) // 1024, 'kB', ' '.join(s[1:40]))
