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
