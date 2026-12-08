"""Build the sounds of globe 3, „Griūvantys ledo tiltai“ (Python 3 + ffmpeg).

Original synthesis, CC0: a slow D minor string theme (bowed ensemble, cello line, sparse
pizzicato), thin ice cracking and breaking, an ice plank laid into a rope bridge and one falling
into the abyss, a rope creak, the hollow abyss wind (loop), a beacon catching fire, the elf's fall
and a whole bridge span collapsing.
"""

from math import cos, exp, pi, sin
from pathlib import Path
from random import Random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room import OUT, RATE, TAU, buffer, mix, noise, save, tone, wood_crackle  # noqa: E402
from globe1 import bell, midi  # noqa: E402

TABLE = 2048


def normalize(samples, peak):
    """Scale to a fixed peak (before save's soft clip) so cues sit level with globe 2."""
    top = max(abs(v) for v in samples) or 1
    return [v * peak / top for v in samples]


def string_table(hz):
    """One cycle of a band-limited, slightly darkened sawtooth: the bowed-string timbre."""
    partials = [(n, (1 / n) * exp(-n * hz / 3200)) for n in range(1, 64) if n * hz < 7000]
    table = [sum(a * sin(TAU * n * k / TABLE) for n, a in partials) for k in range(TABLE)]
    top = max(abs(v) for v in table)
    return [v / top for v in table]


def bowed(dst, when, hz, gain, length, attack=0.35, release=0.6, voices=2, seed=0):
    """A bowed string section note: slow attack, delayed ~5 Hz vibrato, two detuned players."""
    table = string_table(hz)
    rng = Random(seed or int(hz * 7 + when * 100))
    for v in range(voices):
        detune = 2 ** ((v - (voices - 1) / 2) * 7 / 1200)
        rate = 4.8 + rng.uniform(0, 0.6)
        lfo = rng.uniform(0, TAU)
        phase = rng.random()

        def sample(t, detune=detune, rate=rate, lfo=lfo):
            nonlocal phase
            depth = 0.0045 * min(1, t / 0.6)
            phase = (phase + hz * detune * (1 + depth * sin(TAU * rate * t + lfo)) / RATE) % 1
            if t < attack:
                env = sin(pi / 2 * t / attack) ** 2
            elif t < length:
                env = 1 - 0.12 * sin(pi * (t - attack) / max(length - attack, 0.01))
            else:
                env = 0.88 * cos(pi / 2 * min(1, (t - length) / release)) ** 2
            return gain / voices * env * table[int(phase * TABLE)]

        mix(dst, when, length + release, sample)


def pizz(dst, when, hz, gain):
    """A pizzicato pluck: a short string ring with a soft finger click."""
    for ratio, g, d in [(1, 1, 0.32), (2, 0.45, 0.16), (3, 0.2, 0.09), (4, 0.08, 0.05)]:
        tone(dst, when, hz * ratio, gain * g, d, 1.2)
    noise(dst, when, 0.015, int(hz), (300, 3000), lambda t: gain * 0.3 * exp(-t / 0.003))


def swept_noise(dst, when, length, seed, low, high, gain):
    """Noise through a band whose edges move: low(t) and high(t) in Hz."""
    rng = Random(seed)
    a = b = 0.0

    def sample(t):
        nonlocal a, b
        white = rng.uniform(-1, 1)
        a += (white - a) * (1 - exp(-TAU * high(t) / RATE))
        b += (a - b) * (1 - exp(-TAU * low(t) / RATE))
        return (a - b) * gain(t)

    mix(dst, when, length, sample)


def crackle(dst, when, length, seed, count, gain, band=(1500, 9000)):
    """Sharp micro-fractures: short bright clicks, thinning out over time."""
    rng = Random(seed)
    for k in range(count):
        t = when + rng.random() ** 1.8 * length
        g = gain * rng.uniform(0.35, 1) * (1 - 0.6 * (t - when) / length)
        noise(dst, t, 0.012, seed * 100 + k, band, lambda u, g=g: g * exp(-u / 0.0025))
        tone(dst, t, rng.uniform(2200, 5200), g * 0.25, 0.01, 0.05)


def creak(dst, when, length, seed, hz, gain, rate=(35, 60)):
    """Stick-slip creak (rope or strained ice): a train of tiny resonant clicks."""
    rng = Random(seed)
    t = 0.0
    while t < length:
        x = t / length
        g = gain * sin(pi * x) ** 0.7 * rng.uniform(0.6, 1)
        tone(dst, when + t, hz * rng.uniform(0.96, 1.04), g, 0.006, 0.03)
        tone(dst, when + t, hz * 2.13, g * 0.35, 0.004, 0.02)
        t += 1 / (rate[0] + (rate[1] - rate[0]) * x) * rng.uniform(0.85, 1.15)


def shards(dst, when, length, seed, count, gain):
    """Ice pieces tinkling as they fall away: later ones lower, quieter, duller (deeper)."""
    rng = Random(seed)
    for _ in range(count):
        x = rng.random() ** 1.3
        far = 1 - 0.85 * x
        hz = rng.uniform(2200, 6000) * (1 - 0.45 * x)
        tone(dst, when + x * length, hz, gain * far * rng.uniform(0.4, 1), 0.05, 0.22)
        tone(dst, when + x * length, hz * 1.53, gain * far * far * 0.3, 0.03, 0.12)


def bridges_theme():
    """A ~29 s loop in D minor, 66 bpm, 4/4: violins, violas, cello and bass, sparse pizzicato."""
    beat = 60 / 66
    bars = 8
    # mix() wraps around the buffer, so notes ringing past the end fade in at the start: a seamless loop.
    piece = buffer(bars * 4 * beat)
    # Melody (beat, midi, length in beats) – original tune.
    melody = [
        (0, 69, 2), (2, 74, 1), (3, 76, 1),
        (4, 77, 3), (7, 74, 1),
        (8, 72, 2), (10, 69, 2),
        (12, 67, 1), (13, 69, 1), (14, 72, 2),
        (16, 74, 1.5), (17.5, 70, 0.5), (18, 67, 2),
        (20, 77, 1), (21, 76, 1), (22, 74, 2),
        (24, 74, 1), (25, 77, 1), (26, 82, 2),
        (28, 81, 2), (30, 73, 1), (31, 76, 1),
    ]
    for b, note, ln in melody:
        bowed(piece, b * beat, midi(note), 0.17, ln * beat * 0.95, attack=min(0.3, ln * beat * 0.4))
    # Chords: Dm, Bb, F, C, Gm, Dm, Bb, A (the A major turns back into Dm at the loop).
    chords = [(50, (62, 65, 69)), (46, (62, 65, 70)), (41, (60, 65, 69)), (48, (60, 64, 67)),
              (43, (62, 67, 70)), (50, (62, 65, 69)), (46, (62, 65, 70)), (45, (61, 64, 69))]
    for bar, (root, voicing) in enumerate(chords):
        t = bar * 4 * beat
        for k, note in enumerate(voicing):
            bowed(piece, t + 0.05 * k, midi(note), 0.06, 4 * beat - 0.3, attack=0.9, release=0.9)
        # Cello: root, then the fifth or octave on beat 3; double bass an octave below, very soft.
        bowed(piece, t, midi(root), 0.13, 2 * beat, attack=0.25, release=0.4)
        bowed(piece, t + 2 * beat, midi(root + (7 if bar % 2 == 0 else 12)),
              0.1, 2 * beat - 0.1, attack=0.25, release=0.5)
        bowed(piece, t, midi(root - 12), 0.07, 4 * beat - 0.2, attack=0.5, release=0.6, voices=1)
        # Sparse pizzicato: chord tones up high, on the off-beats of every other bar.
        if bar % 2:
            for k, b in enumerate((1, 2.5, 3.5)):
                pizz(piece, t + b * beat, midi(voicing[(k + bar) % 3] + 12), 0.06)
    # A few faint, far glassy chimes: frost on the ropes.
    rng = Random(303)
    for _ in range(5):
        bell(piece, rng.uniform(0, bars * 4 * beat), midi(rng.choice([86, 89, 93, 98])), 0.025,
             decay=0.6, length=1.6)
    # The abyss breathing underneath.
    noise(piece, 0, len(piece) / RATE - 0.01, 333, (120, 700),
          lambda t: 0.05 * sin(pi * t / (len(piece) / RATE)) ** 0.5)
    return normalize(piece, 0.52)


def abyss_wind():
    """A 9 s seamless loop: two wrapped noise layers crossfading, with slow hollow swells."""
    length = 9.0
    wind = buffer(length)
    for layer, offset in enumerate((0, length / 2)):
        noise(wind, offset, length, 310 + layer, (70, 480),
              lambda t: abs(sin(pi * t / length)) * (0.7 + 0.3 * sin(TAU * t / (length / 3))))
        # A hollow, whistling band higher up, swelling at another period.
        noise(wind, offset, length, 320 + layer, (240, 380),
              lambda t: 1.4 * abs(sin(pi * t / length)) * (0.5 + 0.5 * sin(TAU * t / (length / 2))))
    return normalize(wind, 0.32)


def effects():
    # Thin ice cracking under feet: crackles with a short glassy creak.
    crack = buffer(0.5)
    crackle(crack, 0, 0.25, 41, 9, 0.9)
    creak(crack, 0.04, 0.16, 42, 1750, 0.25, rate=(70, 110))
    tone(crack, 0.02, 2900, 0.12, 0.09, 0.4, glide=-1400)
    yield 'fragile-crack', normalize(crack, 0.85)

    # An ice plank snaps and shatters; pieces fall away into the depth.
    snap = buffer(1.2)
    noise(snap, 0, 0.09, 43, (700, 10000), lambda t: 1.0 * exp(-t / 0.02))
    crackle(snap, 0.01, 0.15, 44, 8, 0.7)
    tone(snap, 0, 120, 0.55, 0.09, 0.4, glide=-90)
    shards(snap, 0.05, 1.0, 45, 22, 0.12)
    swept_noise(snap, 0.04, 1.15, 46, lambda t: 80, lambda t: 4500 * exp(-t / 0.3) + 250,
                lambda t: 0.35 * exp(-t / 0.35))
    yield 'fragile-break', normalize(snap, 0.9)

    # A plank laid into the rope bridge: a solid wooden-icy thunk, then a short rope creak.
    lay = buffer(0.6)
    tone(lay, 0, 150, 0.7, 0.06, 0.35, glide=-110)
    tone(lay, 0, 330, 0.3, 0.035, 0.2)
    noise(lay, 0, 0.05, 47, (150, 1800), lambda t: 0.7 * exp(-t / 0.012))
    tone(lay, 0.003, 2700, 0.07, 0.05, 0.2)
    creak(lay, 0.12, 0.3, 48, 560, 0.2, rate=(38, 62))
    yield 'plank-lay', normalize(lay, 0.8)

    # A plank slides off and tumbles into the abyss: a scrape, then a falling whoosh fading below.
    fall = buffer(1.4)
    rough = Random(49)
    noise(fall, 0, 0.42, 50, (500, 3800),
          lambda t: 0.45 * sin(pi * t / 0.42) ** 0.6 * (0.6 + 0.4 * rough.random()))
    creak(fall, 0.02, 0.36, 51, 900, 0.12, rate=(25, 45))
    swept_noise(fall, 0.32, 1.06, 52, lambda t: 90 + 200 * exp(-t / 0.4),
                lambda t: 2800 * exp(-t / 0.45) + 250,
                lambda t: 0.6 * min(1, t / 0.12) * exp(-t / 0.3)
                * (0.75 + 0.25 * sin(TAU * 7 * t * (1 - t / 2.5))))
    tone(fall, 0.38, 520, 0.05, 0.4, 0.9, glide=-360)
    yield 'plank-fall', normalize(fall, 0.72)

    # Rope bridge creak.
    rope = buffer(0.5)
    creak(rope, 0.02, 0.42, 53, 480, 0.35, rate=(30, 55))
    noise(rope, 0.02, 0.42, 54, (900, 3000), lambda t: 0.06 * sin(pi * t / 0.42))
    yield 'rope-creak', normalize(rope, 0.7)

    yield 'abyss-wind', abyss_wind()

    # A beacon catches fire: a whoosh, the flame blooming into a roar, a warm crackle.
    fire = buffer(1.3)
    swept_noise(fire, 0, 0.45, 55, lambda t: 250, lambda t: 800 + 4000 * t / 0.45,
                lambda t: 0.5 * sin(pi * t / 0.45) ** 2)
    swept_noise(fire, 0.22, 1.08, 56, lambda t: 60, lambda t: 1400 * exp(-t / 0.6) + 300,
                lambda t: 1.2 * min(1, t / 0.08) * exp(-t / 0.45)
                * (0.8 + 0.2 * sin(TAU * 11 * t)))
    tone(fire, 0.22, 75, 0.25, 0.3, 0.9, glide=-20)
    rng = Random(57)
    for k in range(7):
        when = 0.35 + rng.random() * 0.85
        weight = rng.uniform(0.15, 0.4) * (1.3 - when / 1.3)
        wood_crackle(fire, when, weight, rng.uniform(0.03, 0.06), 570 + k,
                     rng.uniform(2200, 4000), rng.uniform(140, 300))
    yield 'beacon-ignite', normalize(fire, 0.72)

    # The elf falls into the abyss: a descending whoosh fading far below.
    drop = buffer(1.2)
    swept_noise(drop, 0, 1.18, 58, lambda t: 350 * exp(-t / 0.5) + 60,
                lambda t: 3600 * exp(-t / 0.4) + 280,
                lambda t: 0.8 * min(1, t / 0.1) * exp(-t / 0.32))
    tone(drop, 0.02, 820, 0.07, 0.35, 1.0, glide=-600)
    yield 'fall-whoosh', normalize(drop, 0.7)

    # A whole span collapses: cracks, straining ropes, a low groan, shards raining into the abyss.
    span = buffer(1.6)
    for k, (when, weight) in enumerate([(0, 0.7), (0.17, 0.85), (0.38, 1.0)]):
        noise(span, when, 0.08, 60 + k, (600, 9500), lambda t, w=weight: w * exp(-t / 0.018))
        crackle(span, when, 0.12, 63 + k, 6, 0.5 * weight)
    creak(span, 0.03, 0.55, 66, 420, 0.25, rate=(22, 48))
    creak(span, 0.2, 0.45, 67, 610, 0.15, rate=(30, 60))
    tone(span, 0.36, 95, 0.55, 0.2, 0.9, glide=-60)
    shards(span, 0.4, 1.15, 68, 34, 0.11)
    swept_noise(span, 0.36, 1.22, 69, lambda t: 50, lambda t: 3500 * exp(-t / 0.35) + 200,
                lambda t: 0.55 * min(1, t / 0.03) * exp(-t / 0.4))
    yield 'span-collapse', normalize(span, 0.9)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    save('bridges-theme', bridges_theme())
    for name, effect in effects():
        save(name, effect)


if __name__ == '__main__':
    main()
