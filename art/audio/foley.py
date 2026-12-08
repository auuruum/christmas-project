"""Build the bridges globe's foley from CC0 recordings (Python 3 + ffmpeg).

Real wood, rope, glass, metal and paper (art/audio/cc0/, see LICENSE.md there) instead of the
synthesised cues: footsteps on a plank bridge, its rope creak, a plank laid and one falling into
the abyss, fragile ice cracking and breaking (glass, pitched down to sound icier), a span
collapsing, and for trukdis #5 a key part and the gate unlocking; the letter's paper.

    python3 art/audio/foley.py
"""

from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art' / 'audio' / 'cc0'
OUT = ROOT / 'public' / 'audio'
RATE = 44100

# Each cue: (peak in dBFS after mixing, layers). A layer is (file, start s, gain, pitch, lowpass Hz)
# where pitch < 1 is slower and lower (asetrate) and lowpass 0 keeps the full band.
CUES = {
    'bridge-step': (-3, [('kenney-footstep01', 0, 1.0, 1.0, 0)]),
    'rope-creak': (-4, [('kenney-creak1', 0, 1.0, 1.0, 0)]),
    'plank-lay': (-2, [
        ('rubberduck-wooden_02', 0, 1.0, 0.9, 0),
        ('kenney-creak3', 0.12, 0.45, 1.0, 0),
    ]),
    'plank-fall': (-4, [
        ('rubberduck-wooden_01', 0, 1.0, 1.0, 0),
        ('rubberduck-wooden_03', 0.38, 0.45, 0.85, 2500),
        ('rubberduck-wooden_02', 0.8, 0.22, 0.75, 1200),
    ]),
    'fragile-crack': (-4, [('rubberduck-glass_02', 0, 1.0, 0.8, 7000)]),
    'fragile-break': (-2, [
        ('rubberduck-glass_05', 0, 1.0, 0.85, 0),
        ('rubberduck-glass_01', 0.04, 0.6, 0.7, 6000),
    ]),
    'span-collapse': (-2, [
        ('rubberduck-glass_04', 0, 1.0, 0.8, 0),
        ('kenney-creak1', 0.05, 0.7, 0.85, 0),
        ('rubberduck-wooden_03', 0.18, 0.8, 0.8, 0),
        ('rubberduck-glass_05', 0.3, 0.7, 0.7, 5000),
    ]),
    'key-part': (-4, [('kenney-handleCoins2', 0, 1.0, 1.1, 0)]),
    'gate-unlock': (-3, [
        ('rubberduck-key_open_01', 0, 1.0, 1.0, 0),
        ('rubberduck-metal_03', 0.45, 0.6, 0.9, 0),
        ('kenney-doorOpen_2', 0.7, 0.9, 0.85, 0),
    ]),
    'paper': (-5, [('rubberduck-paper_02', 0, 1.0, 1.0, 0)]),
}


def mix(layers, peak, out):
    args = ['ffmpeg', '-v', 'error', '-y']
    chains = []
    for k, (name, start, gain, pitch, lowpass) in enumerate(layers):
        args += ['-i', str(SRC / f'{name}.ogg')]
        f = [f'[{k}:a]aformat=channel_layouts=mono', f'aresample={RATE}']
        if pitch != 1.0:
            f += [f'asetrate={round(RATE * pitch)}', f'aresample={RATE}']
        if lowpass:
            f.append(f'lowpass=f={lowpass}')
        f += [f'volume={gain}', f'adelay={round(start * 1000)}:all=1']
        chains.append(','.join(f) + f'[l{k}]')
    inputs = ''.join(f'[l{k}]' for k in range(len(layers)))
    chains.append(f'{inputs}amix=inputs={len(layers)}:normalize=0[m]')
    graph = ';'.join(chains)
    # Measure the mix's peak, then scale it to the cue's level so the cues sit together.
    probe = ['ffmpeg', '-v', 'info'] + args[3:] + [
        '-filter_complex', graph.replace('[m]', ',volumedetect[m]'), '-map', '[m]', '-f', 'null', '-']
    probe = subprocess.run(probe, capture_output=True, text=True, check=True)
    level = float(re.search(r'max_volume: (-?[\d.]+) dB', probe.stderr).group(1))
    graph = graph.replace('[m]', f',volume={peak - level}dB,areverse,silenceremove=start_periods=1:'
                          'start_threshold=-60dB,areverse[m]')
    subprocess.run(args + ['-filter_complex', graph, '-map', '[m]', '-ac', '1', '-ar', str(RATE),
                           '-c:a', 'libmp3lame', '-q:a', '5', str(out)], check=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (peak, layers) in CUES.items():
        mix(layers, peak, OUT / f'{name}.mp3')
        print(name)


if __name__ == '__main__':
    main()
