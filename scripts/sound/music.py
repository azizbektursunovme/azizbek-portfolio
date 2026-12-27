# music.py : a quiet piece for the background. Felt piano, a warm pad, a plucked string from time to time; D major pentatonic over slow chords.
# It begins and ends in silence, so that it can go round without a seam.
import sys; from common import *
rng = np.random.default_rng(21); BPM = 66; BEAT = 60 / BPM; BAR = 4 * BEAT; BARS = 40; LEN = BARS * BAR + 7; n = int(LEN * RATE); out = np.zeros((n, 2)); keys = np.zeros((n, 2)); pads = np.zeros((n, 2)); strings = np.zeros((n, 2)); bass = np.zeros((n, 2))
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def felt(m, vel, hold):
    # a hammer with felt on it: few highs, the string sings on, each partial a little sharp
    f = hz(m); sec = min(6., hold + 2.2); k = int(sec * RATE); u = np.arange(k) / RATE; y = np.zeros((k, 2)); B = .00032 * 2 ** ((m - 60) / 14); t60 = 1.9 * 2 ** (-(m - 60) / 20)
    for h in range(1, 13):
        fh = f * h * np.sqrt(1 + B * h * h)
        if fh > 7000: break
        a = np.exp(-(h - 1) * (1.02 - .42 * vel)) * (1 if h % 7 else .3); d = t60 / (1 + .42 * (h - 1)); p = rng.uniform(0, 6.28); w = np.sin(2 * np.pi * fh * u + p) * (.72 * np.exp(-u / (d * .45)) + .28 * np.exp(-u / (d * 1.9))) + .5 * np.sin(2 * np.pi * fh * 1.0006 * u + p + 1) * np.exp(-u / d)
        side = .22 * rng.uniform(-1, 1); y += np.stack([w * a * (1 - side), w * a * (1 + side)], 1)
    knock = band(rng.standard_normal(k), 140, 900) * np.exp(-u / .016) * .10 + band(rng.standard_normal(k), 1500, 4000) * np.exp(-u / .006) * .018
    y += knock[:, None] * (.4 + vel); y *= np.minimum(1, u / .0035)[:, None]; off = np.where(u > hold, np.exp(-(u - hold) / .35), 1); y *= off[:, None]; y *= np.minimum(1, (sec - u) / .05)[:, None]
    place = (m - 62) / 40; return y * np.array([1 - .5 * place, 1 + .5 * place]) * vel
def pluck(m, vel):
    # a gut string: noise going round a loop as long as one swing
    f = hz(m); k = int(2.6 * RATE); L = RATE / f; N = int(L - .5); ex = band(rng.standard_normal(N + 64), None, 2600)[-N:]; y = np.zeros(k); y[:N] = ex / np.abs(ex).max(); fr = L - .5 - N; damp = .9945 - .0016 * (m - 60) / 12
    for i in range(N + 1, k, 1):
        if i >= N + 2: y[i] += damp * ((1 - fr) * .5 * (y[i - N] + y[i - N - 1]) + fr * .5 * (y[i - N - 1] + y[i - N - 2]))
    u = np.arange(k) / RATE; y = band(y, 90, 5200) * np.minimum(1, (2.6 - u) / .3); return y * vel
def pad(ms, sec):
    k = int((sec + 3) * RATE); u = np.arange(k) / RATE; y = np.zeros((k, 2)); env = smooth(0, 2.4, u) * smooth(sec + 3, sec - .2, u)
    for m in ms:
        for d in (-.055, -.02, .024, .06):
            f = hz(m + d); ph = 2 * np.pi * f * u + rng.uniform(0, 6.28) + .5 * np.sin(2 * np.pi * rng.uniform(.09, .2) * u + rng.uniform(0, 6)); w = np.sin(ph) + .34 * np.sin(2 * ph) + .15 * np.sin(3 * ph) + .06 * np.sin(4 * ph); y += pan(w, d * 11)
    return band(y, 120, 1500) * env[:, None] / len(ms)
# chords as bass and voicing: Dmaj9  Bm7(11)  Gmaj9  A6sus   |  Em9  F#m7  Gmaj7  Asus
A = [(38, (57, 61, 64, 66)), (35, (57, 62, 64, 66)), (31, (57, 59, 62, 66)), (33, (59, 62, 64, 69))]
Bp = [(40, (55, 59, 62, 66)), (42, (57, 61, 64, 69)), (43, (59, 62, 66, 69)), (33, (57, 62, 64, 71))]
form = [None] * 1 + A + A + A + Bp + A + Bp + A + A + Bp[:3] + A[:1] + A[1:4]
form = form[:BARS - 5] + [(31, (57, 59, 62, 66)), (33, (59, 62, 64, 69)), (38, (57, 61, 64, 66)), (38, (57, 62, 64, 66)), None]
scale = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83]
theme = [[(0, 78, .62), (1.5, 76, .45), (2, 74, .52)], [(.5, 71, .45), (2, 74, .5), (3, 76, .42)], [(0, 78, .55), (2.5, 81, .42)], [(0, 76, .58), (2, 71, .42)]]
other = [[(0, 79, .5), (1, 78, .42), (2.5, 74, .46)], [(0, 76, .5), (3, 73, .36)], [(.5, 74, .46), (2, 78, .48), (3, 81, .4)], [(0, 83, .46), (1.5, 81, .4), (2.5, 76, .42)]]
def hum(w): return max(0, w + rng.normal(0, .011))
for b, c in enumerate(form):
    if c is None: continue
    low, v = c; at0 = b * BAR; s = b - 1; full = min(1, s / 8) if s < 30 else max(.35, 1 - (s - 30) / 9); inB = c in Bp
    k = int((BAR + 1.6) * RATE); u = np.arange(k) / RATE; f = hz(low if low > 32 else low + 0); w = (np.sin(2 * np.pi * f * u) + .38 * np.sin(4 * np.pi * f * u) + .12 * np.sin(6 * np.pi * f * u)) * smooth(0, .09, u) * np.exp(-u / 3.4) * smooth(BAR + 1.6, BAR - .1, u); put(bass, w, at0, .055 * (.6 + .4 * full))
    put(pads, pad([m if m < 64 else m - 12 for m in v] + [v[0] + 12], BAR), at0 - .5 if at0 > .5 else 0, .030 * (.45 + .55 * full))
    # the left hand breaks the chord, never quite the same way
    order = [(0, 0), (1, 1), (1.5, 2), (2.5, 3), (3, 1)] if s % 2 == 0 else [(0, 0), (.5, 2), (1.5, 1), (2.5, 3)]
    if s % 8 == 7: order = [(0, 0), (.06, 1), (.12, 2), (.18, 3)]
    for w, i in order: put(keys, felt(v[i], float(np.clip(.30 + .08 * full + rng.normal(0, .03), .2, .5)), BAR - w * BEAT * .7), hum(at0 + w * BEAT + (BEAT * .045 if w % 1 else 0)), .20)
    if s >= 4 and s < 31 and not (12 <= s < 14):
        for w, m, vel in (other if inB else theme)[s % 4]:
            if rng.random() < .16: continue
            m2 = m + (12 if (s // 8) == 2 and rng.random() < .25 and m < 80 else 0); put(keys, felt(m2, vel * (.75 + .25 * full), 1.9), hum(at0 + w * BEAT + (BEAT * .045 if w % 1 else 0)), .21)
    if s in (10, 11, 14, 15, 18, 19, 22, 23, 26, 27):
        for w in sorted(rng.choice([.5, 1.5, 2, 2.75, 3.25, 3.5], 3, replace=False)): put(strings, pan(pluck(int(rng.choice([m for m in scale if any((m - q) % 12 == 0 for q in v)] or scale)), rng.uniform(.5, .8)), .45), hum(at0 + w * BEAT), .055)
u = np.arange(n) / RATE; sway = 1 + .10 * np.sin(2 * np.pi * u / (BAR * 2)); pads *= sway[:, None]
hall = room(3.4, 3600, ((.017, .3), (.029, .25), (.043, .18))); dry = keys * 1. + strings * .9 + pads * .8; mix = dry + fftconvolve(keys * .9 + strings * 1.5 + pads * .8, hall, axes=0)[:n] * .34 + bass
air = band(noise(n), 300, 5000) * .00035; mix += air; mix = band(mix, 32, 9500); mix *= (smooth(0, 1.2, u) * smooth(LEN, LEN - 6.5, u))[:, None]
# As loud as it is meant to be heard: an iPhone does not let a page turn the volume down (components/music.ts). Nothing in it
# sounds above 8 kHz, which 24000 samples a second hold.
save(mix, sys.argv[1] if len(sys.argv) > 1 else '../../public/journey/sound/music.mp3', '-q:a 5 -ar 24000', -30.4)
