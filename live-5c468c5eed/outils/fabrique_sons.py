"""Fabrique tous les sons du site par calcul (aucun enregistrement extérieur).
Copyright (C) 2026. AGPL-3.0-or-later pour ce programme ; les sons produits sont en CC0.
Usage : python outils/fabrique_sons.py
"""
import os, wave
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sons')
rng = np.random.default_rng(808)
T = lambda d: np.arange(int(d * SR)) / SR
TAU = 2 * np.pi


def band(x, lo, hi, soft=0.15):
    """filtre passe-bande doux, dans le domaine des fréquences"""
    f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-9
    g = 1 / (1 + (lo / f) ** (1 / soft)) / (1 + (f / hi) ** (1 / soft))
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


def save(name, x, peak=0.9):
    x = x - np.mean(x)
    n = min(len(x), int(0.004 * SR))
    x[-n:] *= np.linspace(1, 0, n)
    x = x / np.max(np.abs(x)) * peak
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())


# --- batterie -------------------------------------------------------------
def kick():
    t = T(0.42)
    f = 49 + 210 * np.exp(-t * 55) + 60 * np.exp(-t * 14)
    body = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t * 6.5)
    click = band(rng.normal(size=len(t)), 1500, 9000) * np.exp(-t * 350)
    return np.tanh(2.2 * body + 0.5 * click)

def metal(d):  # les six ondes carrées de la TR-808
    t = T(d)
    return sum(np.sign(np.sin(TAU * f * t + p)) for f, p in
               zip((205.3, 304.4, 369.6, 522.7, 540, 800), rng.uniform(0, 6, 6)))

def hat(d, decay):
    x = band(metal(d), 7000, 15000)
    return x * np.exp(-T(d) * decay)

def clap():
    t = T(0.32)
    n = band(rng.normal(size=len(t)), 850, 3800)
    env = 0.55 * np.exp(-t * 17)
    for at in (0, 0.011, 0.022, 0.032):
        env += np.where(t >= at, np.exp(-(t - at) * 260), 0)
    return n * env

def shaker():
    t = T(0.12)
    n = band(rng.normal(size=len(t)), 5200, 12500)
    return n * np.minimum(t / 0.022, 1) * np.exp(-np.maximum(t - 0.022, 0) * 48)

save('bd', kick()); save('cp', clap()); save('hh', hat(0.09, 60)); save('oh', hat(0.34, 11)); save('sh', shaker())

# --- samples à découper : 1,6 s = 8 tranches de 0,2 s, tous en la mineur ---
SLICE = 0.2
VOWELS = {  # formants : (fréquence, largeur, force)
    'a': ((800, 90, 1), (1200, 110, .6), (2700, 160, .3)),
    'e': ((450, 70, 1), (1900, 120, .5), (2600, 160, .3)),
    'i': ((300, 60, 1), (2300, 130, .5), (3000, 170, .35)),
    'o': ((480, 70, 1), (850, 90, .55), (2500, 160, .15)),
    'u': ((330, 60, 1), (750, 80, .35), (2300, 160, .1)),
}

def sing(f0, v1, v2, d=SLICE, vib=0.004, rough=0.0):
    t = T(d)
    pitch = f0 * (1 + vib * np.sin(TAU * 5.5 * t) - 0.05 * np.exp(-t * 60))
    ph = TAU * np.cumsum(pitch) / SR
    mix = np.clip((t / d - 0.15) / 0.5, 0, 1)
    out = np.zeros(len(t))
    env = lambda f, v: sum(a / (1 + ((f - c) / b) ** 2) for c, b, a in VOWELS[v])
    for h in range(1, int(9000 / f0)):
        amp = env(h * f0, v1) * (1 - mix) + env(h * f0, v2) * mix
        out += amp / h ** 0.45 * np.sin(h * ph + rough * rng.normal() )
    return out

def consonant(kind, n):
    x = np.zeros(n); t = np.arange(n) / SR
    if kind == 't': x += band(rng.normal(size=n), 2500, 9000) * np.exp(-t * 160)
    if kind == 's': x += band(rng.normal(size=n), 5000, 12000) * np.exp(-((t - .03) / .02) ** 2)
    if kind == 'k': x += band(rng.normal(size=n), 1200, 4000) * np.exp(-t * 120)
    return x

def norm(x): return x / np.max(np.abs(x))

def syllables(seq, **kw):
    parts = []
    for f0, v1, v2, c in seq:
        x = norm(sing(f0, v1, v2, **kw)); t = T(SLICE)
        x *= np.minimum(t / 0.012, 1) * np.minimum((SLICE - t) / 0.03, 1)
        if c: x = x * np.clip((t - .02) / .02, 0, 1) + 0.6 * norm(consonant(c, len(t)))
        parts.append(x)
    return np.concatenate(parts)

A, C, D, E, G = 220, 261.63, 293.66, 329.63, 196
save('voix', syllables([(A, 'a', 'e', 't'), (A, 'o', 'a', None), (C, 'e', 'i', 'k'), (A, 'u', 'a', None),
                        (E, 'a', 'a', 's'), (D, 'i', 'e', None), (G, 'o', 'u', 'k'), (A, 'e', 'a', 't')]))
save('robot', np.tanh(3 * syllables([(110, a, b, c) for a, b, c in
     [('o', 'a', 'k'), ('a', 'i', None), ('u', 'o', 't'), ('i', 'a', None), ('e', 'o', 's'), ('a', 'u', 'k'), ('i', 'i', None), ('o', 'e', 't')]], vib=0)))

def choir():
    chords = [(A, C, E), (A, C, E), (A, D, E), (A, C, E), (C, E, G * 2), (A, D, E), (G, D, G * 2), (A, C, E)]
    vs = 'aoeuaoia'
    return np.concatenate([norm(sum(sing(f * k, v, 'a', vib=.007) for f in ch for k in (.997, 1.004)))
                           * np.minimum(T(SLICE) / .015, 1) for ch, v in zip(chords, vs)])
save('choeur', choir())

def modem():
    out = []
    for a, b, r in ((880, 1318.5, 20), (1760, 880, 40), (1046.5, 880, 10), (2637, 1760, 40), (880, 880, 5), (1174.7, 1760, 20), (3520, 880, 80), (1318.5, 1046.5, 20)):
        t = T(SLICE); f = np.where(np.sin(TAU * r * t) > 0, a, b)
        out.append(np.tanh(2 * np.sin(TAU * np.cumsum(f) / SR)) * np.minimum((SLICE - t) / .02, 1))
    return band(np.concatenate(out), 500, 5000)
save('modem', modem(), 0.7)

def radio():
    t = T(SLICE * 8); n = band(rng.normal(size=len(t)), 500, 3500)
    gate = np.repeat(np.array([1, .3, .8, .15, 1, .5, .2, .9]), int(SLICE * SR))
    tone = np.concatenate([np.sin(TAU * f * T(SLICE)) for f in (880, 1760, 880, 1318.5, 1046.5, 880, 1760, 1318.5)])
    n = np.resize(gate, len(t)) * norm(n) + .45 * np.resize(tone, len(t)) * (np.sin(TAU * 27.5 * t) > 0)
    return np.round(np.tanh(1.6 * n) * 12) / 12
save('radio', radio(), 0.7)

def bells():
    t = T(SLICE)
    return np.concatenate([np.sin(TAU * f * t + 5 * np.exp(-t * 18) * np.sin(TAU * f * r * t)) * np.exp(-t * 13)
                           for f, r in ((440, 3.5), (880, 1.41), (523.25, 2), (659.25, 3.5), (440, 1.41), (1318.5, 2), (392, 3.5), (880, 5.4))])
save('metal', bells())

# --- variantes de batterie ---------------------------------------------------
def boom(d, low, sweep, fast, mid, slow, decay, drive, click):
    t = T(d)
    f = low + sweep * np.exp(-t * fast) + mid * np.exp(-t * slow)
    tick = band(rng.normal(size=len(t)), 1800, 9000) * np.exp(-t * 400)
    return np.tanh(drive * np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t * decay) + click * tick)

save('bd_dur', boom(.4, 50, 260, 60, 70, 16, 5.5, 7, 1.2), .72)        # hard techno : saturé
save('bd_sec', boom(.26, 54, 180, 90, 40, 25, 13, 1.8, 1.4))      # court et claquant
save('bd_rond', boom(.5, 45, 70, 40, 30, 12, 6, 1.1, .05))        # dub : tout en graves
save('bd_gabber', boom(.46, 55, 420, 45, 110, 12, 3.2, 16, 1.5), .62)  # hardcore

def snare():
    t = T(.24)
    tone = (np.sin(TAU * 186 * t) + .6 * np.sin(TAU * 331 * t)) * np.exp(-t * 26)
    return np.tanh(1.6 * (tone + 1.1 * norm(band(rng.normal(size=len(t)), 1200, 9000)) * np.exp(-t * 19)))

def rim():
    t = T(.07)
    return np.tanh(3 * (np.sin(TAU * 1720 * t) + .8 * np.sin(TAU * 480 * t)) * np.exp(-t * 95))

def snap():
    t = T(.16); n = norm(band(rng.normal(size=len(t)), 1700, 3600))
    return n * (np.exp(-t * 55) * .8 + np.where(t >= .013, np.exp(-(t - .013) * 180), 0))

save('cp_caisse', snare()); save('cp_rim', rim()); save('cp_doigts', snap())

def noisehat(d, decay):
    x = .75 * norm(band(rng.normal(size=int(d * SR)), 6500, 16000)) + .35 * norm(band(metal(d), 5000, 12000))
    return x * np.exp(-T(d) * decay)

def ride(d, decay):
    t = T(d)
    ring = sum(np.sin(TAU * f * t + p) for f, p in zip((3170, 4230, 5410, 6890, 8120, 9760), rng.uniform(0, 6, 6)))
    return (norm(ring) + .3 * norm(band(rng.normal(size=len(t)), 5000, 13000)) * np.exp(-t * 60)) * np.exp(-t * decay)

save('hh_sec', noisehat(.06, 85)); save('oh_sec', noisehat(.3, 13))
save('hh_ride', ride(.16, 26)); save('oh_ride', ride(.5, 7))

def tambourine():
    t = T(.16); x = np.zeros(len(t))
    for at in (0, .014, .031, .05):
        x += np.where(t >= at, np.exp(-(t - at) * 70), 0) * norm(band(rng.normal(size=len(t)), 7000, 15000))
    return x

def tick():
    t = T(.03)
    return np.sin(TAU * 2637 * t) * np.exp(-t * 210)

save('sh_tamb', tambourine()); save('sh_clic', tick(), 0.7)

# --- autres samples à découper, mêmes règles : 8 tranches, notes la do ré mi sol ---
edge = lambda d=SLICE: np.minimum(T(d) / .006, 1) * np.minimum((d - T(d)) / .02, 1)

def siren():
    out = []
    for a, b in ((440, 659.25), (659.25, 440), (440, 880), (880, 440), (523.25, 659.25), (659.25, 523.25), (440, 440), (880, 659.25)):
        k = np.clip(T(SLICE) / SLICE * 1.6, 0, 1)
        ph = TAU * np.cumsum(a * (b / a) ** k) / SR
        out.append(np.tanh(2.5 * (np.sin(ph) + .35 * np.sin(2 * ph))) * edge())
    return np.concatenate(out)
save('sirene', siren(), 0.7)

def shout():
    out = []
    for f0, v1, v2 in ((330, 'e', 'i'), (294, 'o', 'o'), (330, 'a', 'a'), (440, 'e', 'i'), (262, 'u', 'o'), (330, 'a', 'e'), (220, 'o', 'a'), (440, 'i', 'a')):
        t = T(SLICE)
        x = norm(sing(f0, v1, v2, vib=.012)) + .25 * norm(band(rng.normal(size=len(t)), 900, 4500))
        out.append(np.tanh(2.6 * x * np.exp(-t * 6)) * edge())
    return np.concatenate(out)
save('cri', shout())

def stabs():
    out = []
    for k, ch in enumerate(((A, C, E), (A, C, E), (A, D, E), (C, E, G * 2), (A, C, E), (G, C, E), (D, A * 2, E), (A, C, E))):
        t = T(SLICE)
        x = sum(2 * ((f * m * t + p) % 1) - 1 for f in ch for m, p in ((1, 0), (1.006, .3), (.5, .6)))
        out.append(norm(band(x, 90, (2600, 1200, 3800, 1800, 5200, 1400, 3000, 800)[k])) * np.exp(-t * (9, 16, 9, 12, 7, 16, 9, 20)[k]) * edge())
    return np.concatenate(out)
save('stab', stabs())

def drops():
    out = []
    for f in (880, 1318.5, 1046.5, 1760, 784, 1174.7, 880, 659.25):
        t = T(SLICE)
        ph = TAU * np.cumsum(f * (1 + .5 * np.exp(-t * 90))) / SR
        out.append((np.sin(ph) + .3 * np.sin(2.01 * ph) * np.exp(-t * 40)) * np.exp(-t * 22) * edge())
    return np.concatenate(out)
save('gouttes', drops(), 0.75)

# --- transitions : l'impact à l'arrivée d'une partie ---------------------------
def impact():
    t = T(2.2)
    low = np.sin(TAU * np.cumsum(38 + 90 * np.exp(-t * 9)) / SR) * np.exp(-t * 2.6)
    crash = norm(band(rng.normal(size=len(t)), 2500, 14000)) * np.exp(-t * 3.4)
    wash = norm(band(rng.normal(size=len(t)), 200, 1800)) * np.exp(-t * 5)
    return np.tanh(1.5 * low + .75 * crash + .4 * wash)

save('impact', impact())
