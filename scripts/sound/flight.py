# flight.py : what one hears from the gate to the clouds, second by second as in components/journey/{flight,jetWorld}.ts
import sys; from common import *
BOARD, ROLL, LIFT, CLOUD, OUT = 7.2, 8.6, 12.1, (14.2, 15.5, 16.6), 18.7
LEN = 33.; n = int(LEN * RATE); t = np.arange(n) / RATE; mix = np.zeros((n, 2)); outside = np.zeros((n, 2)); cabin = np.zeros((n, 2))
pink = lambda: sum(band(noise(n), None, f) * g for f, g in ((60, 6.), (250, 2.6), (1000, 1.2), (4000, .55), (15000, .25)))

# ---- on the apron: air over open concrete, the little turbine in the tail that keeps the lights on
gust = 1 + .55 * slow(n, .5); wind = band(pink(), 90, 700) * (.055 * gust)[:, None] + band(noise(n), 1500, 6000) * (.0045 * np.clip(gust, 0, 3) ** 2)[:, None]
near = at([(0, .35), (5, 1), (BOARD, 1.1)], t); hum = np.zeros(n)
for k, a in ((1, .5), (2, .32), (3, .16), (4, .1), (6, .05)): hum += np.sin(2 * np.pi * 392 * k * t + 1.7 * k + .25 * np.sin(2 * np.pi * .7 * t)) * a
whine = np.sin(2 * np.pi * np.cumsum(6350 + 14 * slow(n, 3)) / RATE) * .35 + np.sin(2 * np.pi * np.cumsum(4720 + 9 * slow(n, 3)) / RATE) * .3
apu = pan((hum * .020 + whine * .011) * near, .5) + band(noise(n), 500, 7500) * (.034 * near)[:, None] * np.array([.75, 1.1]) + band(noise(n), 120, 420) * (.05 * near)[:, None]
outside += wind + apu
def bird(when, base, p, g):
    for i in range(rng.integers(3, 6)):
        d = rng.uniform(.05, .10); m = int(d * RATE); u = np.arange(m) / m; f = base * (1 + .25 * np.sin(u * np.pi * rng.uniform(.6, 1.6)) + .06 * i % .2); put(outside, pan(np.sin(2 * np.pi * np.cumsum(f) / RATE) * np.sin(np.pi * u) ** 2, p), when + i * rng.uniform(.10, .15), g)
for w, b, p in ((.6, 3900, -.7), (2.7, 4300, -.5), (4.1, 3600, .8)): bird(w, b, p, .012)

# ---- steps: a leather sole on concrete, then on the aluminium of the stairs
def sole(hard):
    m = int(.22 * RATE); y = np.zeros(m); u = np.arange(m) / RATE
    for d, g in ((0, 1.), (.062 + rng.uniform(0, .02), .55)):
        i = int(d * RATE); k = m - i; e = np.exp(-u[:k] / .011); y[i:] += (band(rng.standard_normal(k), 700, 3800) * e * .55 + band(rng.standard_normal(k), 90, 320) * np.exp(-u[:k] / .020) * 1.7) * g * hard; y[i:] += np.sin(2 * np.pi * 118 * u[:k]) * np.exp(-u[:k] / .018) * .5 * g
    grit = rng.standard_normal(m) * (rng.random(m) > .985) * np.exp(-u / .06) * 2.2; return y + band(grit, 1800, 9000) * .5
hall = room(.5, 5000, ((.021, .5), (.037, .3)))
steps = np.zeros((n, 2)); k = 0
for i in range(1, 13):
    w = i * .561
    if w > 6.8: break
    side = .16 * (-1) ** i
    if w < 5.05: put(steps, pan(sole(rng.uniform(.85, 1.1)), side), w - .02, .17)
    else:
        ring = struck([(287, .55, .085), (468, .5, .07), (731, .42, .060), (1184, .30, .045), (1893, .20, .032), (3120, .12, .02)], .5, .02); put(steps, pan(ring, side), w - .02, .12); put(steps, pan(sole(.7), side), w - .02, .13)
        rail = struck([(1630, .3, .16), (2710, .2, .11), (4380, .1, .07)], .5, .02); put(steps, pan(rail, .35 * side / abs(side)), w + .05, .010)
outside += wet(steps, hall, .16)

# ---- the engines: two shafts a hair apart, their blades, and the air they burn
def turbine(speed, detune, saw, blades):
    # speed: turns a second; saw: how much of the buzz of a hard-driven fan
    f = speed * (1 + detune) * (1 + .0022 * slow(n, 7) + .0015 * slow(n, 23)); ph = 2 * np.pi * np.cumsum(f) / RATE; y = np.zeros(n); r = np.random.default_rng(int(detune * 1e5) + 9)
    for h in range(1, 17): y += np.sin(ph * h + r.uniform(0, 6.28)) * (r.uniform(.25, 1) / h ** .75) * (np.ones(n) if h < 3 else saw * .42) * (1 + .3 * slow(n, 2.5))
    return y, np.sin(ph * blades + 2.2 * np.sin(ph)) + .5 * np.sin(ph * blades * 2 + 1) * .6
spool = at([(0, 0), (7.4, .0), (8.4, .27), (ROLL + .3, .30), (ROLL + 1.9, .93), (LIFT + 1.7, .95), (LIFT + 2.9, .84), (OUT, .80), (40, .78)], t); spool = sosfiltfilt(butter(2, 1.6, fs=RATE, output='sos'), spool)
power = np.clip((spool - .2) / .75, 0, 1) ** 1.7; shaft = 42 + 196 * spool
for d, p in ((0., -.35), (.0031, .3)):
    low, blade = turbine(shaft, d, np.clip((spool - .72) / .2, 0, 1), 19)
    cabin += pan(low * (.009 + .019 * power) * (spool > .01), p) + pan(blade * (.0022 + .0065 * np.sin(np.clip(spool, 0, 1) * np.pi) ** 1.2) * smooth(7.4, 8.2, t), p)
breath = 1 + .22 * slow(n, 6) + .16 * slow(n, 1.3)
cabin += band(pink(), 70, 520) * (.150 * power * breath)[:, None] + band(noise(n), 380, 1900) * (.066 * power * breath)[:, None]
# ---- wheels: the joints between the slabs go by under the nose and then under the main wheels
def speed(s): return np.where(s < ROLL, 5 * smooth(BOARD - .4, BOARD + 1, s), 5 + 78 * np.clip((s - ROLL) / (LIFT - ROLL), 0, 1) ** 1.35)
v = speed(t); ground = (t > BOARD) * (t < LIFT); far = np.cumsum(v * ground) / RATE; roll = np.clip(v / 60, 0, 1.4)
rough = band(noise(n), 28, 130) * 2.4 + band(noise(n), 160, 480) * .5; cabin += rough * (.105 * roll ** .8 * smooth(LIFT + .05, LIFT - .12, t) * (t > BOARD))[:, None]
bump = lambda g: (np.sin(2 * np.pi * 58 * (u := np.arange(int(.16 * RATE)) / RATE)) * np.exp(-u / .026) + band(rng.standard_normal(len(u)), 90, 600) * np.exp(-u / .018) * .7) * g
for joint in np.arange(6, far[-1], 6.):
    i = np.searchsorted(far, joint); s = i / RATE; g = .05 + .10 * min(1, v[min(i, n - 1)] / 40)
    if s < LIFT - .05: put(cabin, bump(g * rng.uniform(.7, 1.2)), s); put(cabin, bump(g * 1.15), s + 6.2 / max(5, v[i]))
# ---- the moment the ground lets go; the gear comes up
put(cabin, bump(.20), LIFT + .02); m = int(1.5 * RATE); u = np.arange(m) / m
pump = np.sin(2 * np.pi * np.cumsum(at([(0, 210), (.12, 372), (.85, 398), (1, 300)], u)) / RATE); pump = (pump + .5 * np.sign(pump) * .5 + band(rng.standard_normal(m), 600, 2600) * .5) * np.minimum(1, np.minimum(u / .06, (1 - u) / .08)); put(cabin, pan(pump, -.1), LIFT + .95, .017)
for w, g in ((LIFT + .98, .10), (LIFT + 2.38, .19), (LIFT + 2.52, .14)): put(cabin, bump(g), w); put(cabin, struck([(143, .6, .07), (231, .4, .05), (612, .2, .03)], .4), w, g * .55)
# ---- air along the skin, thicker with speed; in the cloud it shakes everything that is not screwed down
rush = at([(ROLL, 0), (LIFT, .45), (15, .85), (OUT, 1.), (40, 1.)], t); cabin += band(noise(n), 450, 2600) * (.030 * rush * (1 + .14 * slow(n, 2)))[:, None] + band(noise(n), 2600, 7000) * (.0042 * rush)[:, None]
shake = smooth(CLOUD[0] - .4, CLOUD[1], t) * smooth(CLOUD[2] + .2, CLOUD[1] + .3, t); cabin += band(noise(n), 18, 75) * (.42 * shake * np.clip(.4 + slow(n, 3.2), 0, 2))[:, None]
r = CLOUD[0]
while r < CLOUD[2]:
    g = shake[int(r * RATE)]
    if g > .1: put(cabin, pan(struck([(2310, .4, .012), (3870, .3, .009), (1240, .3, .016)], .1, .08), rng.uniform(-.6, .6)), r, .020 * g * rng.uniform(.3, 1)); put(cabin, pan(struck([(4120, .3, .05), (6630, .15, .03)], .2, .01), -.35), r + .01, .006 * g) if rng.random() < .3 else None
    r += rng.uniform(.03, .16)
# takeoff leans on the furniture a little too
for r in np.arange(ROLL + 1.6, LIFT, .11): put(cabin, pan(struck([(1870, .4, .010), (2950, .3, .008)], .08, .1), rng.uniform(-.5, .5)), r + rng.uniform(0, .06), .006 * rng.uniform(.2, 1))
# ---- people's things: the door shuts, the belt, the bell
door = bump(1.)[:]; put(cabin, door, BOARD + .10, .42); put(cabin, struck([(96, .9, .07), (171, .5, .05), (388, .3, .035), (905, .16, .02)], .5), BOARD + .10, .13); put(cabin, struck([(1340, .4, .014), (2620, .35, .010), (4900, .2, .006)], .1), BOARD + .27, .085)
for w, g in ((BOARD + .92, .5), (BOARD + .955, 1.)): put(cabin, pan(struck([(2140, .5, .010), (3480, .45, .008), (5630, .3, .006), (980, .3, .012)], .1), .1), w, .075 * g)
def bell(hz, g, w): put(cabin, struck([(hz, .8, .55), (hz * 2, .14, .30), (hz * 3.01, .05, .16)], 2.2), w, g)
bell(659.3, .062, BOARD + 1.15); bell(523.3, .062, BOARD + 1.62); bell(659.3, .046, 17.3)
# the fuselage lets the lows through and keeps the highs out; it is small and full of leather
cabin = band(cabin, 24, 7800); cabin = wet(cabin, room(.16, 3200, ((.006, .5), (.011, .35))), .10)

# ---- outside again: it goes by on the right, from behind to far ahead
e = t - OUT; way = np.clip(e, 0, None); z = 9 - 34 * way + 0 * way; x = 9.; dist = np.sqrt(x * x + z * z); gone = (e > -.6); close = 9 / np.maximum(dist, 9)
behind = smooth(.1, 1.6, way); y = np.zeros((n, 2)); roar = band(pink(), 45, 900) * .62 + band(noise(n), 700, 4200) * .30; crack = np.clip(1 + .8 * slow(n, 28), 0, 3)
hf = band(noise(n), 1800, 9000) * .26; lvl = close ** .85 * smooth(-.55, .25, e) * gone; fadehf = np.exp(-way * 1.15); y += roar * (lvl * (1 + .5 * behind * (crack - 1)))[:, None] * .50 + hf * (lvl * fadehf)[:, None] * .45
dop = 1 / (1 + (34 / 340) * np.where(z < 0, 1, -1) * smooth(0, .25, np.abs(z) / 60)); f = 3350 * sosfiltfilt(butter(1, 2, fs=RATE, output='sos'), dop); w = np.sin(2 * np.pi * np.cumsum(f) / RATE) + .7 * np.sin(2 * np.pi * np.cumsum(f * 1.013) / RATE); y += pan(w * lvl * np.exp(-way * 2.2) * .035, .6)
side = at([(OUT - .6, .85), (OUT + .5, .75), (OUT + 2.5, .35), (OUT + 7, .12), (40, .05)], t); bal = np.stack([np.sqrt((1 - side) / 2 + .12), np.sqrt((1 + side) / 2 + .12)], 1); y = y * bal; far_ = smooth(1.2, 5, way)[:, None]; y = y * (1 - far_) + band(y, None, 420) * 1.5 * far_
high = band(noise(n), 160, 900) * (.030 * (1 + .5 * slow(n, .5)))[:, None] + band(noise(n), 1500, 5200) * (.0040 * np.clip(1 + slow(n, .8), 0, 3))[:, None]; y += high * smooth(OUT - .3, OUT + 1.5, t)[:, None]; y = wet(y, room(2.6, 1800), .22)

# ---- one after the other, as one moves
muffle = smooth(6.75, 7.35, t)[:, None]; o = outside * (1 - muffle) + band(outside, None, 380) * muffle * .55; o *= smooth(BOARD + .16, BOARD + .10, t)[:, None] * .92 + .08 * smooth(9, 7.2, t)[:, None]
c = cabin * smooth(BOARD - .25, BOARD + .1, t)[:, None] * smooth(OUT + .05, OUT - .45, t)[:, None]; mix = o * 1.25 + c * 1.0 + y * 1.9
mix *= (smooth(0, .35, t) * smooth(LEN, LEN - 7, t))[:, None]; mix = band(mix, 24, None)
# quiet things nearer, loud things not painful
env = np.sqrt(np.maximum(sosfiltfilt(butter(1, 3, fs=RATE, output='sos'), (mix ** 2).mean(1)), 1e-9)); mix *= ((env / .11) ** -.30 * .9)[:, None]
save(mix, sys.argv[1] if len(sys.argv) > 1 else '../../public/journey/sound/flight.mp3', '-b:a 112k -ar 44100', -18.5)
