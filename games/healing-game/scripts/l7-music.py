#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
scripts/l7-music.py -- Level 7 (Dusk Kite / 鸢鸢春信) music generator.

Pure Python + numpy synthesis (additive piano, strings, breathy formant
choir, pads, chimes, FFT-convolution reverb). No samples, no network.

Outputs (default dir build/audio):
  l7-bgm.mp3    in-level BGM. D Lydian, 64 bpm, 4/4, 16 bars = exactly 60.000 s.
                Built to loop circularly: reverb and note tails are folded back
                onto the start, so decoded PCM loops without a click.
  l7-wind.mp3   8 s periodic wind-noise bed (loop-safe by construction). The
                game raises/lowers this loop's gain with the gust strength
                (host.music.setWind). Nothing here is baked to a gust curve.
  l7-clear.mp3  clear theme. D major, 3/4, piano melody accelerating 72 -> 80 bpm
                over 22 bars (~52 s). Strings swell to a peak at ~26-34 s. Ends
                on a held IV (G) -> I (D) with a small chime on the last bar.
  l7-audio-meta.json   exact loop/duration numbers for the player.
  l7-audio.js (--data-js)  window.HGL7AudioData with base64 data URIs, for the
                single-file HTML inliner.

Compression: pure Python cannot encode MP3/AAC itself. The script uses
  1. ffmpeg on PATH (libmp3lame / aac / libvorbis), else
  2. the `lameenc` pip module (MP3 only), else
  3. falls back to 16-bit WAV and warns loudly: the size budget will blow.
MP3 is the default because it plays in QQ's built-in browser on both iOS and
Android; ogg/opus does not on iOS. IMPORTANT for looping: MP3 adds encoder
padding, so decode with WebAudio (decodeAudioData -> AudioBufferSource with
loop=true, loopEnd=meta.bgm.loopSec). A plain <audio loop> can gap ~50 ms.

Usage:
  python scripts/l7-music.py                    # all three, mono 48 kbps
  python scripts/l7-music.py --stereo           # joint stereo, 64 kbps
  python scripts/l7-music.py --only clear --format m4a
  python scripts/l7-music.py --data-js build/audio/l7-audio.js
Exit code 2 if the total size exceeds --budget-kb (default 1536 = 1.5 MB).

Credit: the synthesis techniques are textbook additive/subtractive methods
(Roads, "The Computer Music Tutorial"; Schroeder-style reverb via a decaying
noise impulse response). No third-party music code or samples are used.
Not yet run on the target toolchain: expect roughly 30-90 s of CPU.
"""
import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import wave

import numpy as np

SR = 32000


# ----------------------------------------------------------------- helpers
def mtof(m):
    return 440.0 * 2.0 ** ((np.asarray(m, dtype=np.float64) - 69.0) / 12.0)


def tgrid(n):
    return np.arange(n) / float(SR)


def shape(n, att, rel):
    """Raised-sine attack and release envelope over n samples."""
    e = np.ones(n)
    na = min(n, int(att * SR))
    nr = min(n, int(rel * SR))
    if na > 0:
        e[:na] = np.sin(np.linspace(0, np.pi / 2, na)) ** 2
    if nr > 0:
        e[n - nr:] *= np.cos(np.linspace(0, np.pi / 2, nr)) ** 2
    return e


def band_noise(n, lo, hi, rng):
    """White noise shaped by a Gaussian band in log-frequency (FFT filter)."""
    x = rng.standard_normal(n)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    c = np.log(np.sqrt(lo * hi))
    sd = np.log(hi / float(lo)) / 2.2
    m = np.exp(-((np.log(np.maximum(f, 1.0)) - c) ** 2) / (2 * sd * sd))
    y = np.fft.irfft(X * m, n)
    return y / (np.max(np.abs(y)) + 1e-9)


def add(buf, start, sig, gain, pan=0.0):
    i = int(round(start * SR))
    n = min(len(sig), buf.shape[1] - i)
    if n <= 0 or i < 0:
        return
    a = (pan + 1.0) * np.pi / 4.0
    buf[0, i:i + n] += (sig[:n] * gain * np.cos(a)).astype(np.float32)
    buf[1, i:i + n] += (sig[:n] * gain * np.sin(a)).astype(np.float32)


# ------------------------------------------------------------ instruments
def pad(f, dur, rng, att=1.3, rel=1.8):
    n = int((dur + rel) * SR)
    t = tgrid(n)
    out = np.zeros(n)
    for det, ph in ((-7, 0.3), (0, 1.1), (6, 2.0)):
        ff = f * 2.0 ** (det / 1200.0)
        for h in range(1, 7):
            if ff * h > SR * 0.45:
                break
            out += np.sin(2 * np.pi * ff * h * t + ph * h) / (h ** 1.7)
    out *= 1.0 + 0.05 * np.sin(2 * np.pi * 0.21 * t + rng.random() * 6.28)
    return out * shape(n, att, rel) / 2.2


def formant(fr):
    return (np.exp(-((fr - 800.0) / 380.0) ** 2)
            + 0.6 * np.exp(-((fr - 1250.0) / 450.0) ** 2)
            + 0.25 * np.exp(-((fr - 2700.0) / 800.0) ** 2) + 0.04)


def choir(f, dur, rng, att=0.9, rel=1.3):
    """Breathy synthetic 'ah': vibrato harmonics through formant weights + breath noise."""
    n = int((dur + rel) * SR)
    t = tgrid(n)
    vib = 1 + 0.005 * np.sin(2 * np.pi * 5.1 * t + rng.random() * 6.28) * np.minimum(1.0, t / 1.2)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    out = np.zeros(n)
    for h in range(1, 20):
        fr = f * h
        if fr > SR * 0.45:
            break
        out += formant(fr) * np.sin(h * ph + h * 0.7) / (h ** 0.6)
    out = out / (np.max(np.abs(out)) + 1e-9) * 0.6
    out += 0.12 * band_noise(n, 1500, 5000, rng) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.3 * t))
    return out * shape(n, att, rel)


def piano(f, dur, vel, rng):
    n = int(dur * SR)
    t = tgrid(n)
    out = np.zeros(n)
    tau = 3.2 * (261.6 / f) ** 0.4
    for h in range(1, 12):
        fh = f * h * np.sqrt(1 + 0.00018 * h * h)      # slight string inharmonicity
        if fh > SR * 0.45:
            break
        a = (1.0 / h ** 1.15) * (1.0 if h < 7 else 0.6)
        out += a * np.sin(2 * np.pi * fh * t + rng.random() * 0.5) * np.exp(-t / (tau / (1 + 0.55 * (h - 1))))
    k = max(1, int(0.004 * SR))
    out[:k] *= np.linspace(0, 1, k)
    out += band_noise(n, 800, 3500, rng) * np.exp(-t / 0.015) * 0.08 * vel   # hammer
    out *= (0.4 + 0.6 * vel) * 0.4
    return out * shape(n, 0.0, 0.25)


def strings(f, dur, rng, att=0.7, rel=1.0):
    n = int((dur + rel) * SR)
    t = tgrid(n)
    out = np.zeros(n)
    for det in (-9, 0, 8):
        vib = 1 + 0.004 * np.sin(2 * np.pi * (5.0 + rng.random() * 0.6) * t + rng.random() * 6.28) * np.minimum(1.0, t / 0.9)
        ph = 2 * np.pi * np.cumsum(f * 2.0 ** (det / 1200.0) * vib) / SR
        for h in range(1, 11):
            if f * h > SR * 0.45:
                break
            out += np.sin(h * ph) / (h ** 1.15)
    out += 0.03 * band_noise(n, 2000, 6000, rng)
    return out * shape(n, att, rel) / 3.5


def chime(f, dur=3.2):
    n = int(dur * SR)
    t = tgrid(n)
    out = np.zeros(n)
    for r, a, d in ((1.0, 1.0, 1.8), (2.76, 0.5, 1.2), (5.40, 0.25, 0.8), (8.93, 0.12, 0.5)):
        if f * r > SR * 0.45:
            continue
        out += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d)
    k = max(1, int(0.002 * SR))
    out[:k] *= np.linspace(0, 1, k)
    return out * shape(n, 0.0, 0.4) * 0.6


def bass(f, dur):
    n = int((dur + 0.8) * SR)
    t = tgrid(n)
    return (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)) * shape(n, 0.35, 0.8) * 0.8


# ----------------------------------------------------------------- reverb
def reverb(x, rt60, seed, lp=4500.0):
    """Convolution with a decaying-noise IR (unit energy). Returns len(x)+len(ir)."""
    n_ir = int(rt60 * 1.1 * SR)
    rng = np.random.default_rng(seed)
    t = np.arange(n_ir) / float(SR)
    ir = rng.standard_normal(n_ir) * np.exp(-6.9 * t / rt60)
    k = int(0.02 * SR)
    ir[:k] *= np.linspace(0, 1, k)
    F = np.fft.rfft(ir)
    f = np.fft.rfftfreq(n_ir, 1.0 / SR)
    ir = np.fft.irfft(F / (1.0 + (f / lp) ** 2), n_ir)
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-12
    N = 1 << int(np.ceil(np.log2(len(x) + n_ir)))
    y = np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(ir, N), N)
    return y[:len(x) + n_ir]


def master(buf, loop_len=None, rt=3.0, wet=0.38, seed=1, out_len=None):
    chans = []
    for ch in range(2):
        x = buf[ch].astype(np.float64)
        if loop_len:                                    # circular: fold tails onto the start
            d = x[:loop_len].copy()
            spill = x[loop_len:]
            d[:len(spill)] += spill
            w = reverb(d, rt, seed + ch)
            wl = w[:loop_len].copy()
            sp = w[loop_len:]
            wl[:len(sp)] += sp
            chans.append(d * 0.85 + wl * wet)
        else:
            w = reverb(x, rt, seed + ch)
            d = np.zeros(len(w))
            d[:len(x)] = x
            y = d * 0.85 + w * wet
            chans.append(y[:out_len] if out_len else y)
    st = np.stack(chans)
    st /= (np.max(np.abs(st)) + 1e-9) / 0.89
    return st


def fade(st, fin=0.02, fout=1.5):
    n = st.shape[1]
    a, b = int(fin * SR), int(fout * SR)
    st[:, :a] *= np.linspace(0, 1, a)
    st[:, n - b:] *= np.linspace(1, 0, b) ** 1.5
    return st


# ------------------------------------------------------------------ score
CH = {   # name: (bass midi, chord tones midi)
    'D': (38, [57, 62, 66, 69]), 'Bm': (47, [59, 62, 66, 71]),
    'G': (43, [59, 62, 67, 71]), 'A': (45, [57, 61, 64, 69]),
    'Dmaj7': (38, [62, 66, 69, 73]), 'E/D': (38, [64, 68, 71, 76]),
    'Bm7': (47, [59, 62, 66, 69]), 'A/C#': (49, [57, 61, 64, 69]),
    'F#m7': (42, [57, 61, 64, 66]), 'E': (40, [64, 68, 71, 76]),
}
LYD = [62, 64, 66, 68, 69, 71, 73]          # D Lydian (G# is the raised 4th)

BGM_CHORDS = ['Dmaj7', 'E/D', 'Bm7', 'A/C#', 'Dmaj7', 'E/D', 'F#m7', 'E'] * 2
BGM_CHOIR = [74, 76, 74, 73, 74, 76, 73, 71, 74, 76, 74, 73, 78, 76, 73, 71]

CLEAR_CHORDS = ['D', 'D', 'Bm', 'G', 'D', 'A', 'Bm', 'G', 'D', 'A', 'Bm', 'G',
                'D', 'A', 'G', 'A', 'D', 'Bm', 'G', 'G', 'G', 'D']      # bars 19-21 = held IV, 22 = I
MEL = [   # per bar: (beat offset, midi, beats)
    [(0, 78, 2), (2, 76, 1)], [(0, 74, 3)], [(0, 71, 1), (1, 74, 1), (2, 78, 1)], [(0, 79, 2), (2, 78, 1)],
    [(0, 76, 2), (2, 74, 1)], [(0, 73, 1), (1, 76, 1), (2, 81, 1)], [(0, 78, 2), (2, 76, 1)], [(0, 74, 3)],
    [(0, 81, 2), (2, 83, 1)], [(0, 85, 3)], [(0, 83, 1.5), (1.5, 81, 1.5)], [(0, 79, 1), (1, 81, 1), (2, 83, 1)],
    [(0, 81, 2), (2, 78, 1)], [(0, 76, 1), (1, 78, 1), (2, 81, 1)], [(0, 79, 2), (2, 78, 1)], [(0, 76, 3)],
    [(0, 78, 2), (2, 76, 1)], [(0, 74, 1.5), (1.5, 71, 1.5)], [(0, 74, 2), (2, 76, 1)], [(0, 79, 3)],
    [(0, 76, 2), (2, 74, 1)], [(0, 74, 6)],
]
# string level over time (s): peak at 26-34 s
KF_T = [0, 14, 20, 26, 34, 40, 46, 52, 60]
KF_G = [0, 0, 0.35, 1.0, 1.0, 0.55, 0.35, 0.30, 0.30]


def clear_timeline(n=22, b0=72.0, b1=80.0):
    starts, beats, t = [], [], 0.0
    for b in range(n):
        bpm = b0 + (b1 - b0) * (b + 0.5) / n
        beat = 60.0 / bpm
        starts.append(t)
        beats.append(beat)
        t += 3 * beat
    return starts, beats, t


# ---------------------------------------------------------------- renderers
def render_bgm(rng):
    beat = 60.0 / 64.0
    bar = 4 * beat
    nb = len(BGM_CHORDS)
    L = int(round(nb * bar * SR))
    buf = np.zeros((2, L + int(8 * SR)), np.float32)
    pans = (-0.5, -0.15, 0.15, 0.5)
    for b, name in enumerate(BGM_CHORDS):
        t0 = b * bar
        bm, tones = CH[name]
        add(buf, t0, bass(mtof(bm), bar), 0.30, 0.0)
        for j, m in enumerate(tones):
            add(buf, t0, pad(mtof(m), bar, rng), 0.20, pans[j % 4])
            add(buf, t0, pad(mtof(m - 12), bar, rng), 0.10, -pans[j % 4] * 0.6)
        if b >= 4:
            add(buf, t0 + 0.1, choir(mtof(BGM_CHOIR[b]), bar - 0.3, rng),
                0.12 if b < 8 else 0.26, 0.3 if b % 2 else -0.3)
        k = int(rng.integers(1, 4))                      # sparse piano
        slots = sorted(rng.choice(8, size=k, replace=False).tolist())
        pool = [m + 12 for m in tones] + [m + 12 for m in LYD]
        for s in slots:
            m = int(rng.choice(pool))
            add(buf, t0 + s * 0.5 * beat, piano(mtof(m), 3.2, 0.55, rng), 0.22, float(rng.uniform(-0.3, 0.4)))
    return master(buf, loop_len=L, rt=3.2, wet=0.42, seed=11), L / float(SR)


def render_wind(rng, secs=8.0):
    n = int(secs * SR)
    t = tgrid(n)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    outs = []
    for ch in range(2):
        X = np.fft.rfft(rng.standard_normal(n))
        y = np.fft.irfft(X * (1.0 / (1.0 + (f / 700.0) ** 2)) * (f / (f + 120.0)), n)
        W = np.fft.rfft(rng.standard_normal(n))
        m = np.exp(-((np.log(np.maximum(f, 1.0)) - np.log(1300.0)) ** 2) / (2 * 0.35 ** 2))
        wh = np.fft.irfft(W * m, n)
        mod = (0.65 + 0.35 * np.sin(2 * np.pi * t / secs + ch)) * (0.85 + 0.15 * np.sin(2 * np.pi * 3 * t / secs + 1.0))
        y = (y / np.max(np.abs(y)) * 0.8
             + wh / np.max(np.abs(wh)) * 0.12 * (0.5 + 0.5 * np.sin(2 * np.pi * 2 * t / secs))) * mod
        outs.append(y)
    st = np.stack(outs)
    st /= (np.max(np.abs(st)) + 1e-9) / 0.8
    return st, secs


def render_clear(rng):
    starts, beats, total = clear_timeline()
    buf = np.zeros((2, int((total + 5.0) * SR)), np.float32)
    spans = (-0.6, -0.2, 0.2, 0.6, 0.0)
    for b in range(22):
        name = CLEAR_CHORDS[b]
        t0, beat = starts[b], beats[b]
        bar = 3 * beat
        bm, tones = CH[name]
        last = (b == 21)
        for j, m in enumerate(tones):                                   # quiet pad bed
            add(buf, t0, pad(mtof(m), bar * (2.0 if last else 1.0), rng, att=1.0), 0.05, spans[j])
        add(buf, t0, piano(mtof(bm + 12), bar * 1.6, 0.6, rng), 0.38, -0.25)     # waltz left hand
        add(buf, t0 + beat, piano(mtof(tones[0]), bar, 0.4, rng), 0.18, -0.15)
        add(buf, t0 + beat, piano(mtof(tones[2]), bar, 0.4, rng), 0.16, -0.05)
        add(buf, t0 + 2 * beat, piano(mtof(tones[1]), bar, 0.4, rng), 0.18, -0.10)
        add(buf, t0 + 2 * beat, piano(mtof(tones[3]), bar, 0.4, rng), 0.16, 0.00)
        for off, m, d in MEL[b]:                                         # melody
            add(buf, t0 + off * beat, piano(mtof(m), d * beat * 1.8 + 0.6, 0.85, rng), 0.50, 0.12)
        g = float(np.interp(t0, KF_T, KF_G))                             # strings swell
        if g > 0.02:
            sdur = bar * (2.2 if last else 1.0) + 0.15
            for j, m in enumerate([tones[0] - 12] + list(tones)):
                add(buf, t0, strings(mtof(m), sdur, rng), 0.11 * g, spans[j % 5])
    t_last = starts[21]
    add(buf, t_last + 0.4 * beats[21], chime(mtof(98)), 0.10, 0.3)       # small closing chime
    add(buf, t_last + 0.4 * beats[21] + 0.55, chime(mtof(93)), 0.07, -0.3)
    out_len = int((total + 3.5) * SR)
    st = master(buf, loop_len=None, rt=2.8, wet=0.36, seed=21, out_len=out_len)
    return fade(st), total


# --------------------------------------------------------------------- I/O
def write_wav(path, st):
    pcm = (np.clip(st.T, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(st.shape[0])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def encode(wav, out, fmt, kbps, ch):
    ff = shutil.which('ffmpeg')
    if ff:
        codec = {'mp3': ['-c:a', 'libmp3lame'], 'm4a': ['-c:a', 'aac'], 'ogg': ['-c:a', 'libvorbis']}[fmt]
        cmd = [ff, '-y', '-loglevel', 'error', '-i', wav, '-ac', str(ch)] + codec + ['-b:a', '%dk' % kbps]
        if fmt == 'mp3' and ch == 2:
            cmd += ['-joint_stereo', '1']
        cmd.append(out)
        if subprocess.run(cmd).returncode == 0:
            return out
        print('WARN: ffmpeg failed for %s' % out, file=sys.stderr)
    if fmt == 'mp3':
        try:
            import lameenc
            with wave.open(wav, 'rb') as w:
                frames = w.readframes(w.getnframes())
            enc = lameenc.Encoder()
            enc.set_bit_rate(kbps)
            enc.set_in_sample_rate(SR)
            enc.set_channels(ch)
            enc.set_quality(2)
            data = enc.encode(frames) + enc.flush()
            with open(out, 'wb') as fh:
                fh.write(data)
            return out
        except ImportError:
            pass
    print('WARN: no encoder (install ffmpeg or `pip install lameenc`). Shipping WAV; it WILL exceed the size budget.',
          file=sys.stderr)
    return wav


def to_channels(st, stereo):
    return st if stereo else (st[0:1] + st[1:2]) / 2.0


MIME = {'.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav'}


def main():
    global SR
    ap = argparse.ArgumentParser(description='Level 7 music generator (BGM, wind bed, clear theme).')
    ap.add_argument('--out', default='build/audio')
    ap.add_argument('--only', choices=['all', 'bgm', 'wind', 'clear'], default='all')
    ap.add_argument('--sr', type=int, default=32000, help='sample rate (32000 is valid for MP3)')
    ap.add_argument('--format', choices=['mp3', 'm4a', 'ogg'], default='mp3')
    ap.add_argument('--stereo', action='store_true', help='joint stereo (default mono)')
    ap.add_argument('--bitrate', type=int, default=0, help='kbps for bgm/clear (default 48 mono / 64 stereo)')
    ap.add_argument('--wind-bitrate', type=int, default=32)
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--budget-kb', type=int, default=1536)
    ap.add_argument('--data-js', default='', help='also write a base64 data-URI JS bundle to this path')
    ap.add_argument('--keep-wav', action='store_true')
    a = ap.parse_args()
    SR = a.sr
    kbps = a.bitrate or (64 if a.stereo else 48)
    os.makedirs(a.out, exist_ok=True)
    jobs = ['bgm', 'wind', 'clear'] if a.only == 'all' else [a.only]
    meta = {'sr': SR, 'format': a.format}
    files = {}
    for name in jobs:
        rng = np.random.default_rng(a.seed + {'bgm': 0, 'wind': 100, 'clear': 200}[name])
        print('rendering %s ...' % name, flush=True)
        if name == 'bgm':
            st, secs = render_bgm(rng)
            meta['bgm'] = {'loopSec': round(secs, 3), 'bpm': 64, 'key': 'D Lydian', 'meter': '4/4'}
        elif name == 'wind':
            st, secs = render_wind(rng)
            meta['wind'] = {'loopSec': secs}
        else:
            st, secs = render_clear(rng)
            meta['clear'] = {'beatSheetSec': round(secs, 2), 'durSec': round(st.shape[1] / float(SR), 2),
                             'bpm': '72-80', 'key': 'D major', 'meter': '3/4',
                             'stringsPeakSec': [26, 34], 'chimeAtSec': round(secs - 3 * 60.0 / 80.0 * 0.95 + 0.2, 1)}
        ch = 2 if (a.stereo and name != 'wind') else 1
        st = to_channels(st, ch == 2)
        wav = os.path.join(a.out, 'l7-%s.wav' % name)
        write_wav(wav, st)
        out = encode(wav, os.path.join(a.out, 'l7-%s.%s' % (name, a.format)), a.format,
                     a.wind_bitrate if name == 'wind' else kbps, ch)
        if out != wav and not a.keep_wav:
            os.remove(wav)
        files[name] = out
    with open(os.path.join(a.out, 'l7-audio-meta.json'), 'w') as fh:
        json.dump(meta, fh, indent=2, ensure_ascii=False)
    if a.data_js:
        d = {'meta': meta}
        for k, p in files.items():
            ext = os.path.splitext(p)[1]
            with open(p, 'rb') as fh:
                d[k] = 'data:%s;base64,%s' % (MIME[ext], base64.b64encode(fh.read()).decode('ascii'))
        with open(a.data_js, 'w') as fh:
            fh.write('window.HGL7AudioData=' + json.dumps(d) + ';\n')
        print('wrote %s (%.0f KB, base64)' % (a.data_js, os.path.getsize(a.data_js) / 1024.0))
    total = 0
    print('\n%-34s %9s %9s' % ('file', 'KB', 'kbps'))
    for k, p in files.items():
        sz = os.path.getsize(p)
        total += sz
        dur = meta.get(k, {}).get('loopSec') or meta.get(k, {}).get('durSec') or 1
        print('%-34s %9.1f %9.1f' % (p, sz / 1024.0, sz * 8 / 1000.0 / dur))
    print('%-34s %9.1f   (budget %d KB)' % ('TOTAL', total / 1024.0, a.budget_kb))
    if total / 1024.0 > a.budget_kb:
        print('OVER BUDGET: lower --bitrate, drop --stereo, or use --sr 24000 (mp3 ok).', file=sys.stderr)
        sys.exit(2)


if __name__ == '__main__':
    main()
