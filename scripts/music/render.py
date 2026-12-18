"""Render the shop loop and alternate recordings with numpy and imageio-ffmpeg.

Run python scripts/music/render.py from the repo root. Only day.ogg ships
with the game. The synth, room and percussion use no sample library.
"""
from pathlib import Path
import subprocess

import imageio_ffmpeg
import numpy as np

from score import CHORDS, SCORES

SR = 32000
TAU = 2 * np.pi
ROOT = Path(__file__).resolve().parents[2]


def midi(name):
    return (60 + dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)[name[0]]
            + name.count("#") - name.count("b") + 12 * (name.count("+") - name.count("-")))


def noise(rng, t, low, high):
    f = np.fft.rfftfreq(len(t), 1 / SR)
    spectrum = np.fft.rfft(rng.normal(size=len(t)))
    spectrum *= (f / low)**2 / (1 + (f / low)**2) / (1 + (f / high)**4)
    y = np.fft.irfft(spectrum, n=len(t))
    return y / y.std()


def synth(rng, voice, note, length):
    release = dict(bass=.07, reed=.12, pluck=.16, keys=.28, bell=.52, wood=.2)[voice]
    t = np.arange(round((length + release) * SR)) / SR
    p = TAU * 440 * 2 ** ((note - 69 + rng.normal(0, .017)) / 12) * t
    attack = .004
    if voice == "bass":
        p += .14 * (1 - np.exp(-35*t))
        y = np.sin(p) + .44*np.sin(2*p)*np.exp(-2*t) + .2*np.sin(3*p)*np.exp(-6*t)
        y *= np.exp(-1.6*t)
        attack = .009
    elif voice == "reed":
        # Soft breath, a quick scoop, then a small vibrato on held notes.
        p += .34*np.exp(-40*t) + .29*np.sin(5.1*TAU*t)*np.minimum(t*2, 1)
        y = np.sin(p) + .14*np.sin(2*p) + .21*np.sin(3*p) + .045*np.sin(5*p)
        y += noise(rng, t, 900, 3100)*(.012 + .07*np.exp(-36*t))
        y *= (.78 + .22*np.exp(-5*t)) * (1 + .035*np.sin(4.7*TAU*t))
        attack = .038
    elif voice == "keys":
        attack = .012
        y = np.sin(p + (.12 + .45*np.exp(-6*t))*np.sin(2*p))
        y += .13*np.sin(1.003*p) + .16*np.sin(4.01*p)*np.exp(-9*t)
        y *= np.exp(-1.55*t)
    elif voice == "pluck":
        y = np.sin(p) + .5*np.sin(2*p)*np.exp(-4*t) + .22*np.sin(3*p)*np.exp(-9*t)
        y += .14*np.sin(5*p)*np.exp(-17*t) + .08*noise(rng, t, 750, 2700)*np.exp(-80*t)
        y *= np.exp(-4.6*t)
    elif voice == "wood":
        y = (np.sin(p)*np.exp(-5.2*t) + .34*np.sin(3.98*p)*np.exp(-22*t)
             + .11*np.sin(9.1*p)*np.exp(-55*t))
        y += noise(rng, t, 620, 2100)*.12*np.exp(-75*t)
    else:
        y = np.sin(p + .34*np.sin(2.004*p)*np.exp(-4*t)) + .28*np.sin(1.004*p)
        y += .18*np.sin(4.16*p)*np.exp(-5*t) + .07*np.sin(6.3*p)*np.exp(-8*t)
        y *= np.exp(-2.8*t)
    return y * np.minimum(t / attack, 1) * np.clip(1 - (t-length)/release, 0, 1)**2


def render(name, bpm, meter, score):
    rng = np.random.default_rng(627 + bpm)
    beat = 60 / bpm
    size = round(len(score) * meter * beat * SR)
    mix = np.zeros((size, 2))
    room = np.zeros_like(mix)
    night, packs = name == "night", name == "packs"
    swing = .09 if packs else .024 if not night else 0

    def put(at, y, level, pan, send):
        # Fold all tails, including early attacks, across the loop boundary.
        start = round((at*beat + rng.normal(0, .005))*SR) % size
        stereo = (y*level*rng.uniform(.93, 1.07))[:, None] * np.sqrt([1-pan, 1+pan])
        first = min(len(y), size - start)
        mix[start:start+first] += stereo[:first]
        mix[:len(y)-first] += stereo[first:]
        room[start:start+first] += send*stereo[:first]
        room[:len(y)-first] += send*stereo[first:]

    def play(voice, at, pitch, beats, level, pan=0):
        y = synth(rng, voice, pitch, beats * beat)
        put(at, y, level, pan, .06 if voice == "bass" else .32 if night else .23)

    def drums(at, scale):
        t = np.arange(round(.28*SR)) / SR
        kick = np.sin(TAU*(54*t + 1.6*(1-np.exp(-38*t)))) * np.exp(-16*t)
        put(at, kick*np.minimum(t*500, 1), .19*scale, 0, .04)
        if not night:
            put(at+2, kick*np.minimum(t*500, 1), .13*scale, 0, .04)
            for pos in (1, 3):
                brush = noise(rng, t, 500, 3600)*np.exp(-27*t) + np.sin(TAU*184*t)*np.exp(-44*t)
                put(at+pos, brush*np.minimum(t*300, 1), .064*scale, -.19, .15)
        for k in range(1, meter*2):
            if night and k not in (2, 4):
                continue
            shake = noise(rng, t, 5200, 7700)*np.exp(-32*t)*np.minimum(t*82, 1)
            put(at+k/2+swing*(k%2), shake, (.041 if k%2 else .023)*scale, .34, .12)

    for i, (chord, melody) in enumerate(score):
        down = meter*i
        root, *tones = map(midi, CHORDS[chord].split())
        bridge, reprise = 16 <= i < 24, 24 <= i < 32
        sparse = i >= 32 or i in (22, 23)
        # A little space before each return. Vary the bass with a pickup
        # into the next chord rather than repeating a single bar underneath.
        play("bass", down, root, 1.68 if night or sparse else 1.3, .36)
        if not sparse and not night:
            # Inversions return to the chord root on beat three.
            alternate = {"DF": 38, "AC": 45, "GB": 43}.get(chord, root+7 if root < 43 else root-5)
            play("bass", down+2, alternate, 1 if packs else 1.4, .24)
        if i%2 and not sparse:
            target = midi(CHORDS[score[(i+1) % len(score)][0]].split()[0])
            play("bass", down+meter-.5+swing, target-1 if target > 36 else target+2, .38, .17)
        if not sparse:
            drums(down, .42 if night else .65 if i < 4 or bridge else 1)
        if night or sparse or bridge:
            pattern = [(0, 0), (.5, 1), (1, 2), (1.5, 3), (2, 2), (2.5, 1)]
            if meter == 4:
                pattern += [(3, 0), (3.5, 1)]
            for j, (pos, idx) in enumerate(pattern):
                if j == 5 and i%2 or sparse and j%2:
                    continue
                play("keys" if night else "pluck", down+pos+(j%2)*swing,
                     tones[idx], 1.32, .134 if j%2 else .16, -.26)
        else:
            strokes = [(.5+swing, .42), (1.5+swing, .64), (3, .62)] if packs else [(0, 1.05), (1.5+swing, .65), (3, .68)]
            for pos, length in strokes:
                for j, pitch in enumerate(tones[:3]):
                    play("pluck" if packs else "keys", down+pos+j*.021, pitch, length,
                         .137 if pos == 0 else .105, -.38+j*.13)
        if i in (4, 6, 9, 11, 13, 20, 24, 26, 28, 30):
            for j, pitch in enumerate(tones[1:]):
                play("keys", down+1+j*.02, pitch, meter-1.3, .061, .36)

        voice = "bell" if night else "wood" if packs else "reed"
        if bridge:
            voice = "reed" if packs or night else "keys"
        if sparse:
            voice = "bell"
        cursor = 0
        for token in melody.split():
            count = int(token[-1]) if token[-1].isdigit() else 1
            pos = cursor/2 + (cursor%2)*swing
            cursor += count
            if token.startswith("."):
                continue
            pitch = midi(token)
            length = (cursor/2 + (cursor%2)*swing - pos) * (.81 if count == 1 else .92)
            level = {"bell": .265, "wood": .46, "keys": .35, "reed": .235}[voice]
            play(voice, down+pos, pitch, length, level*(.87 if pitch >= 76 else 1), .09)
            if reprise and pos < 2.5:
                play("pluck" if night else "bell", down+pos, pitch+12, length, .057, -.33)
        assert cursor == meter*2, (name, i, melody)
        if i%2 and not sparse:
            # Short answering figures in the gap left by the lead.
            for j, idx in enumerate((1, 2, 3)):
                play("wood" if night else "pluck" if packs else "bell",
                     down+meter-1.5+j*.5+(1-j%2)*swing, tones[idx]+12, .43, .091, .45)

    # Circular stereo room with early reflections and a diffuse, darker tail.
    for channel in range(2):
        t = np.arange(SR) / SR
        ir = np.convolve(rng.normal(size=SR), np.hanning(11), mode="same")
        ir *= np.exp(-t*6.4) * np.minimum(t*21, 1)
        ir *= .63 / np.linalg.norm(ir)
        for delay, weight in [(.035, .56), (.077, .39), (.15, .24)]:
            ir[round(SR*(delay+.008*channel))] += weight
        wet = np.fft.rfft(room[:, channel]) * np.fft.rfft(ir, n=size)
        mix[:, channel] += np.fft.irfft(wet, n=size)
    mix = np.tanh(mix*.96)
    mix *= min(.84 / abs(mix).max(), (.104 if night else .118) / np.sqrt(np.mean(mix**2)))
    folder = ROOT / ("public/audio/music" if name == "day" else "output/music")
    folder.mkdir(parents=True, exist_ok=True)
    output = folder / f"{name}.ogg"
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-y", "-f", "f32le",
                    "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "libvorbis", "-q:a", "5",
                    str(output)], input=mix.astype("<f4").tobytes(), check=True)
    print(name, round(size/SR, 2), "seconds", output.stat().st_size, "bytes")


if __name__ == "__main__":
    for key, score in SCORES.items():
        render(key, *score)
