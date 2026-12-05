"""Build the sounds of globe 1, „Užburtas eglių miškas“ (Python 3 + ffmpeg).

Original synthesis, CC0: forest theme with sleigh bells, shard pickup, puzzle solved, footsteps
in snow, the Grinch's shake (low chord + glass hum), three bells and a wrong-bell clank, lamp
lighting, present pickup / delivery / rejection.
"""

from math import exp, pi, sin
from pathlib import Path
from random import Random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room import OUT, RATE, TAU, buffer, mix, noise, save, tone  # noqa: E402


def midi(note):
    return 440 * 2 ** ((note - 69) / 12)


def bell(dst, when, hz, gain, decay=0.9, length=2.4):
    """A small church-like bell: a few inharmonic partials."""
    for ratio, g, d in [(0.5, 0.35, 1.4), (1, 1, 1), (1.19, 0.32, 0.6), (1.5, 0.28, 0.5),
                        (2.0, 0.42, 0.45), (2.74, 0.18, 0.25), (3.76, 0.08, 0.15)]:
        tone(dst, when, hz * ratio, gain * g, decay * d, length)


def jingle(dst, when, seed, gain):
    """One shake of sleigh bells: a cluster of tiny bright pings with a metallic hiss."""
    rng = Random(seed)
    for _ in range(5):
        t = when + rng.uniform(0, 0.05)
        hz = rng.uniform(4200, 6800)
        tone(dst, t, hz, gain * rng.uniform(0.25, 0.5), 0.05, 0.2)
        tone(dst, t, hz * 1.47, gain * 0.15, 0.03, 0.12)
    noise(dst, when, 0.12, seed, (5000, 11000), lambda t: gain * 0.5 * exp(-t / 0.03))


def pluck(dst, when, hz, gain, decay=0.35, length=1.2):
    for ratio, g, d in [(1, 1, 1), (2.0, 0.35, 0.5), (3.0, 0.12, 0.3)]:
        tone(dst, when, hz * ratio, gain * g, decay * d, length)


def forest_theme():
    """A calm 24 s loop in G major: celesta-like melody, soft bass, sleigh bells on the beat."""
    beat = 0.6
    bars = 10
    piece = buffer(bars * 4 * beat)
    # Melody (beat, midi, length in beats) – original tune.
    melody = [
        (0, 74, 1), (1, 76, 1), (2, 79, 2), (4, 78, 1), (5, 76, 1), (6, 74, 2),
        (8, 71, 1), (9, 74, 1), (10, 76, 1.5), (11.5, 74, 0.5), (12, 71, 2), (14, 67, 2),
        (16, 72, 1), (17, 74, 1), (18, 76, 2), (20, 79, 1), (21, 78, 1), (22, 76, 2),
        (24, 74, 1), (25, 72, 1), (26, 71, 1), (27, 69, 1), (28, 71, 3),
        (32, 79, 1), (33, 81, 1), (34, 83, 2), (36, 81, 1), (37, 79, 1), (38, 78, 1),
        (39, 74, 1),
    ]
    for b, note, ln in melody:
        pluck(piece, b * beat, midi(note), 0.22, decay=0.5 * ln, length=1.6 + ln * beat)
        tone(piece, b * beat + 0.004, midi(note + 12), 0.05, 0.25, 1.0)
    # Bass and chord pads: G, C, D, Em, G, C, Am, D, G, D.
    roots = [55, 48, 50, 52, 55, 48, 45, 50, 55, 50]
    for bar, root in enumerate(roots):
        t = bar * 4 * beat
        pluck(piece, t, midi(root - 12), 0.26, decay=0.9, length=2.6)
        pluck(piece, t + 2 * beat, midi(root - 12 + 7), 0.15, decay=0.7, length=2.0)
        third = 3 if root in (52, 45) else 4
        for k, iv in enumerate((0, third, 7)):
            tone(piece, t + 0.02 * k, midi(root + iv), 0.045, 1.4, 2.4)
    # Sleigh bells on beats 2 and 4, softer on the off-beats.
    for b in range(bars * 4):
        jingle(piece, b * beat + (0 if b % 2 else beat * 0.5), 700 + b, 0.22 if b % 2 else 0.1)
    return piece


def effects():
    shard = buffer(1.4)
    for k, note in enumerate([79, 83, 86, 91, 95]):
        bell(shard, k * 0.07, midi(note), 0.18, decay=0.35, length=1.3 - k * 0.07)
    noise(shard, 0, 1.1, 5, (6000, 11000), lambda t: 0.25 * exp(-t / 0.35))
    yield 'shard', shard

    # The last pluck starts at 0.27 s and rings 2 s: the buffer must hold it, or it wraps around.
    solved = buffer(2.3)
    for k, note in enumerate([67, 71, 74, 79]):
        pluck(solved, k * 0.09, midi(note), 0.26, decay=0.9, length=2.0)
    bell(solved, 0.36, midi(86), 0.12, decay=0.8, length=1.8)
    yield 'solved', solved

    # A boot in fresh snow: a soft muffled press, then many tiny squeaky grains packing together.
    step = buffer(0.24)
    noise(step, 0, 0.12, 12, (60, 420), lambda t: 0.5 * min(1, t / 0.012) * exp(-t / 0.045))
    grains = Random(13)
    for k in range(46):
        when = 0.008 + 0.15 * grains.random() ** 1.6
        gain = grains.uniform(0.12, 0.38) * (1 - when / 0.2)
        length = grains.uniform(0.003, 0.009)
        band = (grains.uniform(1400, 2600), grains.uniform(4500, 8000))
        noise(step, when, length, 100 + k, band,
              lambda t, g=gain, n=length: g * min(1, t / 0.0006) * exp(-t / (n * 0.35)))
    yield 'step', step

    shake = buffer(2.6)
    for hz in [55, 58.3, 82.4, 87.3]:
        tone(shake, 0.02, hz, 0.3, 1.0, 2.4, glide=-3)
    # The glass hums: two close tones beating, rising a little.
    for hz in [880, 886]:
        mix(shake, 0.1, 2.4, lambda t, hz=hz: 0.12 * sin(pi * min(t, 2.4) / 2.4)
            * sin(TAU * (hz * t + 12 * t * t)))
    noise(shake, 0, 2.4, 77, (200, 1800), lambda t: 0.5 * sin(pi * t / 2.4) ** 2
          * (0.6 + 0.4 * sin(TAU * 7 * t)))
    for k in range(6):
        jingle(shake, 0.15 + k * 0.32, 900 + k, 0.18)
    yield 'shake', shake

    for i, note in enumerate([84, 79, 72]):
        b = buffer(2.4)
        bell(b, 0, midi(note), 0.3, decay=0.9)
        yield f'bell-{i}', b

    clank = buffer(1.0)
    for hz in [233, 247, 349]:
        tone(clank, 0, hz, 0.3, 0.12, 0.8)
    noise(clank, 0, 0.3, 41, (150, 2600), lambda t: 0.9 * exp(-t / 0.05))
    yield 'clank', clank

    lamp = buffer(0.9)
    noise(lamp, 0, 0.35, 8, (500, 5000), lambda t: 0.6 * sin(pi * t / 0.35) ** 2)
    bell(lamp, 0.2, midi(91), 0.12, decay=0.4, length=0.7)
    yield 'lamp', lamp

    pickup = buffer(0.5)
    noise(pickup, 0, 0.2, 61, (900, 6000), lambda t: 0.5 * sin(pi * t / 0.2))
    pluck(pickup, 0.1, midi(79), 0.22, decay=0.2, length=0.4)
    yield 'pickup', pickup

    deliver = buffer(1.0)
    pluck(deliver, 0, midi(76), 0.25, decay=0.4, length=0.8)
    pluck(deliver, 0.12, midi(83), 0.25, decay=0.5, length=0.85)
    jingle(deliver, 0.1, 15, 0.25)
    yield 'deliver', deliver

    reject = buffer(0.6)
    tone(reject, 0, 196, 0.4, 0.12, 0.5, glide=-120)
    tone(reject, 0.12, 165, 0.35, 0.12, 0.45, glide=-90)
    yield 'reject', reject


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    save('forest-theme', forest_theme())
    for name, effect in effects():
        save(name, effect)
